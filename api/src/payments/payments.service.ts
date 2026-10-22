import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EscrowStatus, JobStatus, PaymentStatus, QuoteStatus, Prisma, EscrowTransaction } from '@prisma/client';
import { createHmac, createHash, timingSafeEqual } from 'crypto';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { StitchService } from './stitch.service';
import { PaystackService } from './paystack.service';
import { Optional } from '@nestjs/common';
import { DeliveryService } from '../delivery/delivery.service';

type ProviderPaymentEvent = {
  eventId: string;
  type: string;
  data: {
    paymentIntentId?: string;
    externalReference?: string;
    providerReference?: string;
    amountCents?: number;
    currency?: string;
    status?: string;
  };
};

async function appendCaptureLedger(
  tx: Prisma.TransactionClient,
  payment: { id: string; jobId: string; amountCents: number; currency: string; providerReference: string | null },
  escrowId?: string,
) {
  // Balanced, append-only journal: the captured amount moves from provider clearing
  // into the liability owed to the escrow beneficiary. Unique keys make retries safe.
  await tx.ledgerEntry.createMany({
    data: [
      {
        idempotencyKey: `payment:${payment.id}:capture:provider-clearing`,
        journalId: `payment:${payment.id}:capture`,
        type: 'PAYMENT_CAPTURED',
        accountCode: 'PROVIDER_CLEARING',
        direction: 'DEBIT',
        jobId: payment.jobId,
        paymentIntentId: payment.id,
        escrowId,
        amountCents: payment.amountCents,
        currency: payment.currency,
        providerReference: payment.providerReference,
      },
      {
        idempotencyKey: `payment:${payment.id}:capture:escrow-liability`,
        journalId: `payment:${payment.id}:capture`,
        type: 'PAYMENT_CAPTURED',
        accountCode: 'ESCROW_LIABILITY',
        direction: 'CREDIT',
        jobId: payment.jobId,
        paymentIntentId: payment.id,
        escrowId,
        amountCents: payment.amountCents,
        currency: payment.currency,
        providerReference: payment.providerReference,
      },
    ],
    skipDuplicates: true,
  });
}

const PAYABLE_STATUSES: PaymentStatus[] = [
  PaymentStatus.CREATED,
  PaymentStatus.FAILED,
  PaymentStatus.CANCELLED,
];

const ALREADY_SETTLED_STATUSES: PaymentStatus[] = [
  PaymentStatus.PROCESSING,
  PaymentStatus.PAID,
];

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stitch: StitchService,
    private readonly config: ConfigService,
    private readonly delivery: DeliveryService,
    @Optional() private readonly paystack?: PaystackService,
  ) {}

  async create(userId: string, data: any) {
    const job = await this.prisma.job.findUnique({
      where: { id: data.jobId },
      include: { quotes: true, client: { select: { id: true, email: true, phone: true } } },
    });

    if (!job || job.clientId !== userId) throw new NotFoundException('Job not found');
    if (job.status !== JobStatus.ACCEPTED) throw new BadRequestException('Job must have an accepted quote');

    const quote = job.quotes.find((item) => item.id === data.quoteId && item.status === 'ACCEPTED');
    if (!quote) throw new BadRequestException('Accepted quote not found');

    let paymentIntent = await this.prisma.paymentIntent.findUnique({ where: { jobId: job.id } });
    if (!paymentIntent) {
      try {
        paymentIntent = await this.prisma.paymentIntent.create({
          data: { jobId: job.id, provider: this.config.get<string>('PAYMENT_PROVIDER', 'stitch'), amountCents: quote.amountCents, currency: quote.currency },
        });
      } catch (error) {
        // A concurrent request may have won the unique(jobId) insert. Reuse that row.
        paymentIntent = await this.prisma.paymentIntent.findUnique({ where: { jobId: job.id } });
        if (!paymentIntent) throw error;
      }
    }

    if (paymentIntent.amountCents !== quote.amountCents || paymentIntent.currency !== quote.currency) {
      if (!PAYABLE_STATUSES.includes(paymentIntent.status)) {
        throw new ConflictException('Payment amount differs from the accepted quote; contact support before retrying');
      }
      const updated = await this.prisma.paymentIntent.updateMany({
        where: { id: paymentIntent.id, status: paymentIntent.status },
        data: { provider: this.config.get<string>('PAYMENT_PROVIDER', 'stitch'), amountCents: quote.amountCents, currency: quote.currency, providerReference: null, checkoutUrl: null },
      });
      if (!updated.count) throw new ConflictException('Payment state changed while refreshing the accepted quote');
      paymentIntent = await this.prisma.paymentIntent.findUniqueOrThrow({ where: { id: paymentIntent.id } });
    }
    if (paymentIntent.status === PaymentStatus.PAID) throw new ConflictException('Payment is already confirmed');
    if (paymentIntent.status === PaymentStatus.PROCESSING && paymentIntent.checkoutUrl) {
      return { paymentIntentId: paymentIntent.id, checkout_url: paymentIntent.checkoutUrl, status: paymentIntent.status, mode: paymentIntent.provider === 'paystack' ? 'paystack-test' : this.config.get<string>('STITCH_MODE', 'mock') };
    }
    if (paymentIntent.status === PaymentStatus.PROCESSING) {
      throw new ConflictException('Checkout is already being initialized. Retry shortly.');
    }
    if (
      !([PaymentStatus.CREATED, PaymentStatus.FAILED, PaymentStatus.CANCELLED] as PaymentStatus[]).includes(
        paymentIntent.status,
      )
    ) {
      throw new ConflictException(`Payment cannot be started from ${paymentIntent.status}`);
    }

    const selectedProvider = this.config.get<string>('PAYMENT_PROVIDER', 'stitch');
    if (paymentIntent.provider !== selectedProvider) {
      const switched = await this.prisma.paymentIntent.updateMany({
        where: { id: paymentIntent.id, status: paymentIntent.status, providerReference: null, checkoutUrl: null },
        data: { provider: selectedProvider },
      });
      if (!switched.count) throw new ConflictException('Payment provider cannot be changed after checkout has started');
      paymentIntent = await this.prisma.paymentIntent.findUniqueOrThrow({ where: { id: paymentIntent.id } });
    }

    const attempt = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.paymentIntent.updateMany({
        where: { id: paymentIntent.id, status: paymentIntent.status },
        data: { status: PaymentStatus.PROCESSING, checkoutUrl: null },
      });
      if (claimed.count !== 1) throw new ConflictException('Checkout is already being initialized. Retry shortly.');
      const previous = await tx.paymentAttempt.findFirst({ where: { paymentIntentId: paymentIntent.id }, orderBy: { attemptNumber: 'desc' }, select: { attemptNumber: true } });
      const attemptNumber = (previous?.attemptNumber || 0) + 1;
      const externalReference = previous ? `${paymentIntent.id}-attempt-${attemptNumber}` : paymentIntent.id;
      return tx.paymentAttempt.create({ data: { paymentIntentId: paymentIntent.id, attemptNumber, externalReference, status: 'PROCESSING' } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5000, timeout: 10000 });

    try {
      const checkout = selectedProvider === 'paystack'
        ? await this.paystack!.createCheckout({
            paymentIntentId: paymentIntent.id,
            jobId: job.id,
            externalReference: attempt.externalReference,
            amountCents: paymentIntent.amountCents,
            currency: paymentIntent.currency,
            email: job.client.email,
          })
        : await this.stitch.createCheckout({
            paymentIntentId: paymentIntent.id,
            externalReference: attempt.externalReference,
            amountCents: paymentIntent.amountCents,
            currency: paymentIntent.currency,
            payerId: userId,
            payerEmail: job.client.email,
            payerPhone: job.client.phone || undefined,
          });
      const updated = await this.prisma.$transaction(async (tx) => {
        await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { providerReference: checkout.providerReference, checkoutUrl: checkout.checkoutUrl, status: 'PROCESSING' } });
        return tx.paymentIntent.update({
          where: { id: paymentIntent.id },
          data: { providerReference: checkout.providerReference, checkoutUrl: checkout.checkoutUrl, status: PaymentStatus.PROCESSING },
        });
      });
      return { paymentIntentId: updated.id, checkout_url: updated.checkoutUrl, status: updated.status, mode: checkout.mode };
    } catch (error) {
      // In real mode the provider may have accepted the request before a timeout.
      // Keep the attempt PROCESSING for reconciliation instead of creating a duplicate.
      if (selectedProvider === 'stitch' && this.config.get<string>('STITCH_MODE') !== 'real') {
        await this.prisma.$transaction(async (tx) => {
          await tx.paymentAttempt.updateMany({ where: { id: attempt.id, status: 'PROCESSING' }, data: { status: 'FAILED' } });
          await tx.paymentIntent.updateMany({ where: { id: paymentIntent.id, status: PaymentStatus.PROCESSING, checkoutUrl: null }, data: { status: PaymentStatus.FAILED } });
        });
      }
      throw error;
    }
  }


  /**
   * Release jobs that were accepted but never funded. We only reopen when no
   * payment has been captured and the payment intent is not processing, so a
   * delayed provider webhook cannot race a cancellation into a free job.
   */
  @Cron('*/5 * * * *')
  async expireUnfundedAcceptedJobs() {
    const expiryHours = this.config.get<number>('UNPAID_ACCEPTED_JOB_EXPIRY_HOURS', 24);
    const cutoff = new Date(Date.now() - expiryHours * 60 * 60_000);
    const candidates = await this.prisma.job.findMany({
      where: { status: JobStatus.ACCEPTED, updatedAt: { lt: cutoff }, escrow: { is: null } },
      select: { id: true, clientId: true, title: true }, take: 50, orderBy: { updatedAt: 'asc' },
    });
    for (const job of candidates) {
      await this.prisma.$transaction(async (tx) => {
        const freshPayment = await tx.paymentIntent.findUnique({ where: { jobId: job.id } });
        if (freshPayment && ALREADY_SETTLED_STATUSES.includes(freshPayment.status)) return;
        const changed = await tx.job.updateMany({ where: { id: job.id, status: JobStatus.ACCEPTED, updatedAt: { lt: cutoff } }, data: { status: JobStatus.OPEN } });
        if (!changed.count) return;
        await tx.quote.updateMany({ where: { jobId: job.id, status: QuoteStatus.ACCEPTED }, data: { status: QuoteStatus.SUBMITTED } });
        if (freshPayment && PAYABLE_STATUSES.includes(freshPayment.status)) {
          await tx.paymentIntent.updateMany({
            where: { id: freshPayment.id, status: freshPayment.status },
            data: { status: PaymentStatus.CANCELLED, checkoutUrl: null },
          });
        }
        await tx.auditEvent.create({ data: { userId: job.clientId, action: 'UNFUNDED_ACCEPTED_JOB_EXPIRED', resourceType: 'Job', resourceId: job.id, metadata: { expiryHours } } });
      });
    }
  }

  @Cron('*/5 * * * *')
  async reconcilePendingProviderPayments() {
    if (this.config.get<string>('PAYMENT_PROVIDER', 'stitch') !== 'stitch' || this.config.get<string>('STITCH_MODE') !== 'real') return;
    const pending = await this.prisma.paymentIntent.findMany({ where: { provider: 'stitch', status: PaymentStatus.PROCESSING, createdAt: { lt: new Date(Date.now() - 90_000) } }, include: { job: { select: { clientId: true } }, attempts: { orderBy: { attemptNumber: 'desc' }, take: 1 } }, orderBy: { updatedAt: 'asc' }, take: 25 });
    for (const payment of pending) {
      try {
        const latestAttempt = payment.attempts[0];
        const externalReference = latestAttempt?.externalReference || payment.id;
        const result = await this.stitch.getPaymentRequestByExternalReference(externalReference);
        if (!result) {
          // Allow retry only after the provider definitively reports that the external
          // reference does not exist and a conservative reconciliation grace period elapsed.
          if (Date.now() - payment.updatedAt.getTime() > 30 * 60_000) {
            await this.prisma.$transaction(async (tx) => {
              if (latestAttempt) await tx.paymentAttempt.updateMany({ where: { id: latestAttempt.id, status: 'PROCESSING' }, data: { status: 'FAILED' } });
              const failedCount = await tx.paymentIntent.updateMany({ where: { id: payment.id, status: PaymentStatus.PROCESSING }, data: { status: PaymentStatus.FAILED, checkoutUrl: null } });
              if (failedCount.count) await tx.auditEvent.create({ data: { userId: payment.job.clientId, action: 'PAYMENT_ATTEMPT_NOT_FOUND_AFTER_TIMEOUT', resourceType: 'PaymentIntent', resourceId: payment.id, metadata: { externalReference, ageMs: Date.now() - payment.updatedAt.getTime() } } });
            });
          }
          continue;
        }
        const successful = result.status === 'PaymentInitiationRequestCompleted';
        const failed = ['PaymentInitiationRequestCancelled', 'PaymentInitiationRequestExpired'].includes(result.status);
        if (!successful && !failed) {
          if (result.checkoutUrl) await this.prisma.$transaction(async (tx) => {
            if (latestAttempt) await tx.paymentAttempt.updateMany({ where: { id: latestAttempt.id, status: 'PROCESSING' }, data: { providerReference: result.providerReference, checkoutUrl: result.checkoutUrl } });
            await tx.paymentIntent.updateMany({ where: { id: payment.id, status: PaymentStatus.PROCESSING }, data: { providerReference: result.providerReference, checkoutUrl: result.checkoutUrl } });
          });
          continue;
        }
        const canonical = { eventId: `reconcile_${externalReference}_${result.status}`, type: successful ? 'payment.succeeded' : 'payment.failed', data: {
          paymentIntentId: payment.id, providerReference: result.providerReference,
          ...(result.amountCents ? { amountCents: result.amountCents } : {}), ...(result.currency ? { currency: result.currency } : {}), status: result.status,
        } };
        const raw = Buffer.from(JSON.stringify(canonical));
        const secret = this.config.get<string>('PAYMENT_WEBHOOK_SECRET');
        if (!secret) continue;
        await this.handleProviderWebhook(raw, createHmac('sha256', secret).update(raw).digest('hex'));
      } catch (error) {
        // A reconciliation error is not a payment failure. Retry next interval and keep the funds locked.
      }
    }
  }

  /**
   * Generic HMAC webhook contract. A real Stitch adapter must map Stitch's documented
   * event/signature format to this canonical event before enabling STITCH_MODE=real.
   */
  async handleProviderWebhook(rawBody: Buffer | undefined, signature: string | undefined, provider = 'stitch', signatureAlgorithm: 'sha256' | 'sha512' = provider === 'paystack' ? 'sha512' : 'sha256', secretOverride?: string) {
    const secret = secretOverride || (provider === 'paystack' ? this.config.get<string>('PAYSTACK_SECRET_KEY') : this.config.get<string>('PAYMENT_WEBHOOK_SECRET'));
    if (!secret || !rawBody || !signature) throw new ForbiddenException('Payment webhook signature is not configured or missing');
    const normalizedSignature = signature.replace(/^sha(?:256|512)=/i, '').trim().toLowerCase();
    const expected = createHmac(signatureAlgorithm, secret).update(rawBody).digest('hex');
    const providedBuffer = Buffer.from(normalizedSignature, 'hex');
    const expectedBuffer = Buffer.from(expected, 'hex');
    if (providedBuffer.length !== expectedBuffer.length || !timingSafeEqual(providedBuffer, expectedBuffer)) {
      throw new ForbiddenException('Invalid payment webhook signature');
    }

    let event: ProviderPaymentEvent;
    try { event = JSON.parse(rawBody.toString('utf8')) as ProviderPaymentEvent; }
    catch { throw new BadRequestException('Invalid webhook JSON'); }
    if (!event?.eventId || !event.type || !event.data || typeof event.data !== 'object') {
      throw new BadRequestException('Webhook event is missing required fields');
    }
    if (event.eventId.length > 255 || event.type.length > 100) {
      throw new BadRequestException('Webhook event identifier or type is too long');
    }
    if (!['payment.succeeded', 'payment.failed'].includes(event.type)) {
      return { received: true, ignored: true, eventId: event.eventId };
    }
    if (!event.data.paymentIntentId && !event.data.providerReference) {
      throw new BadRequestException('Webhook must identify a payment intent or provider reference');
    }
    if (event.type === 'payment.succeeded') {
      if (!Number.isSafeInteger(event.data.amountCents) || (event.data.amountCents ?? 0) <= 0) {
        throw new BadRequestException('Successful payment webhook must include a positive integer amountCents');
      }
      if (!event.data.currency || !/^[A-Z]{3}$/i.test(event.data.currency)) {
        throw new BadRequestException('Successful payment webhook must include a 3-letter currency');
      }
      if (!event.data.providerReference) {
        throw new BadRequestException('Successful payment webhook must include the provider reference');
      }
    }

    const payloadHash = createHash('sha256').update(rawBody).digest('hex');
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.providerWebhookEvent.create({
          data: { provider, eventId: event.eventId, eventType: event.type, payloadHash, status: 'RECEIVED' },
        });
        let attempt = event.data.providerReference
          ? await tx.paymentAttempt.findUnique({ where: { providerReference: event.data.providerReference } })
          : null;
        if (!attempt && event.data.externalReference) {
          attempt = await tx.paymentAttempt.findUnique({ where: { externalReference: event.data.externalReference } });
        }
        if (attempt && event.data.providerReference && !attempt.providerReference) {
          attempt = await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { providerReference: event.data.providerReference } });
        } else if (attempt && event.data.providerReference && attempt.providerReference !== event.data.providerReference) {
          throw new ConflictException('Provider reference does not match the payment attempt');
        }
        const payment = event.data.paymentIntentId
          ? await tx.paymentIntent.findUnique({ where: { id: event.data.paymentIntentId }, include: { job: { include: { quotes: true } }, attempts: { orderBy: { attemptNumber: 'desc' }, take: 1 } } })
          : attempt
            ? await tx.paymentIntent.findUnique({ where: { id: attempt.paymentIntentId }, include: { job: { include: { quotes: true } }, attempts: { orderBy: { attemptNumber: 'desc' }, take: 1 } } })
            : await tx.paymentIntent.findFirst({ where: { providerReference: event.data.providerReference }, include: { job: { include: { quotes: true } }, attempts: { orderBy: { attemptNumber: 'desc' }, take: 1 } } });
        if (!payment) throw new NotFoundException('Payment intent for webhook was not found');
        if (attempt && attempt.paymentIntentId !== payment.id) throw new ConflictException('Provider reference belongs to a different payment intent');
        // A provider may have accepted a request but our response/database update may
        // have timed out. Reconciliation identifies the intent and safely attaches the
        // provider reference to its current in-flight attempt.
        if (!attempt && event.data.providerReference && (event.data.paymentIntentId || event.data.externalReference)) {
          const pendingAttempt = event.data.externalReference
            ? await tx.paymentAttempt.findUnique({ where: { externalReference: event.data.externalReference } })
            : await tx.paymentAttempt.findFirst({ where: { paymentIntentId: payment.id, providerReference: null, status: 'PROCESSING' }, orderBy: { attemptNumber: 'desc' } });
          if (pendingAttempt) attempt = await tx.paymentAttempt.update({ where: { id: pendingAttempt.id }, data: { providerReference: event.data.providerReference } });
        }
        if (attempt) await tx.providerWebhookEvent.update({ where: { provider_eventId: { provider, eventId: event.eventId } }, data: { paymentAttemptId: attempt.id } });
        if (attempt && payment.attempts[0] && attempt.id !== payment.attempts[0].id && event.type === 'payment.failed') {
          await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { status: 'FAILED' } });
          await tx.providerWebhookEvent.update({ where: { provider_eventId: { provider, eventId: event.eventId } }, data: { status: 'PROCESSED', processedAt: new Date() } });
          return { received: true, ignored: true, eventId: event.eventId };
        }
        if (attempt && payment.attempts[0] && attempt.id !== payment.attempts[0].id && event.type === 'payment.succeeded') {
          await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { status: 'NEEDS_REVIEW' } });
          await tx.providerWebhookEvent.update({ where: { provider_eventId: { provider, eventId: event.eventId } }, data: { status: 'NEEDS_REVIEW', processedAt: new Date(), failureReason: 'Success arrived for an older checkout attempt' } });
          await tx.auditEvent.create({ data: { userId: payment.job.clientId, action: 'LATE_SUCCESS_FROM_OLDER_PAYMENT_ATTEMPT', resourceType: 'PaymentIntent', resourceId: payment.id, metadata: { eventId: event.eventId, attemptId: attempt.id, latestAttemptId: payment.attempts[0].id, providerReference: event.data.providerReference } } });
          return { received: true, needsReview: true, eventId: event.eventId };
        }
        if (payment.provider !== provider) throw new ConflictException('Webhook provider does not match payment provider');
        if (!attempt && event.data.providerReference && payment.providerReference && payment.providerReference !== event.data.providerReference) {
          throw new ConflictException('Provider reference does not match the payment intent');
        }
        if (event.data.amountCents !== undefined && event.data.amountCents !== payment.amountCents) {
          throw new ConflictException('Provider amount does not match the expected payment amount');
        }
        if (event.data.currency && event.data.currency.toUpperCase() !== payment.currency.toUpperCase()) {
          throw new ConflictException('Provider currency does not match the expected payment currency');
        }
        const isCurrentAttempt = Boolean(attempt && payment.attempts[0]?.id === attempt.id);
        if (event.data.providerReference && (isCurrentAttempt || !payment.providerReference)) {
          const attached = await tx.paymentIntent.updateMany({
            where: { id: payment.id, ...(payment.providerReference ? { providerReference: payment.providerReference } : { providerReference: null }) },
            data: { providerReference: event.data.providerReference },
          });
          if (attached.count !== 1) throw new ConflictException('Provider reference changed during reconciliation');
          payment.providerReference = event.data.providerReference;
        }

        // A provider success arriving after local cancellation is a reconciliation case,
        // not a retryable webhook failure. Acknowledge it and keep funds out of escrow
        // until operations verifies the provider transaction and decides the remedy.
        if (event.type !== 'payment.failed' && payment.status === PaymentStatus.CANCELLED) {
          if (attempt) await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { status: 'NEEDS_REVIEW' } });
          await tx.providerWebhookEvent.update({
            where: { provider_eventId: { provider, eventId: event.eventId } },
            data: { status: 'NEEDS_REVIEW', processedAt: new Date() },
          });
          await tx.auditEvent.create({
            data: {
              userId: payment.job.clientId,
              action: 'LATE_PAYMENT_AFTER_CANCELLATION',
              resourceType: 'PaymentIntent',
              resourceId: payment.id,
              metadata: { provider, eventId: event.eventId, providerReference: event.data.providerReference || null, amountCents: payment.amountCents, currency: payment.currency },
            },
          });
          return { received: true, needsReview: true, eventId: event.eventId };
        }

        const wasAlreadyPaid = payment.status === PaymentStatus.PAID;
        const acceptedQuote = payment.job.quotes.find((q) => q.status === 'ACCEPTED');
        if (event.type === 'payment.succeeded' && payment.status === PaymentStatus.FAILED) {
          if (attempt) await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { status: 'NEEDS_REVIEW' } });
          await tx.providerWebhookEvent.update({ where: { provider_eventId: { provider, eventId: event.eventId } }, data: { status: 'NEEDS_REVIEW', processedAt: new Date(), failureReason: 'Success arrived after the payment was locally marked failed' } });
          await tx.auditEvent.create({ data: { userId: payment.job.clientId, action: 'LATE_PAYMENT_SUCCESS_AFTER_FAILURE', resourceType: 'PaymentIntent', resourceId: payment.id, metadata: { eventId: event.eventId, providerReference: event.data.providerReference || null, amountCents: payment.amountCents, currency: payment.currency } } });
          return { received: true, needsReview: true, eventId: event.eventId };
        }
        if (event.type === 'payment.failed') {
          if (attempt) await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { status: 'FAILED' } });
          const isLatestAttempt = !attempt || !payment.attempts[0] || attempt.id === payment.attempts[0].id;
          const failed = isLatestAttempt ? await tx.paymentIntent.updateMany({
            where: { id: payment.id, status: { in: [PaymentStatus.CREATED, PaymentStatus.PROCESSING] } },
            data: { status: PaymentStatus.FAILED },
          }) : { count: 0 };
          if (failed.count) await this.delivery.enqueueNotification(tx, payment.job.clientId, 'PAYMENT_FAILED', 'Payment could not be completed', `Payment for ${payment.job.title} was not completed. You can retry checkout or contact support if you were charged.`, { jobId: payment.jobId, paymentIntentId: payment.id });
        } else {
          if (
            !([PaymentStatus.CREATED, PaymentStatus.PROCESSING, PaymentStatus.PAID] as PaymentStatus[]).includes(
              payment.status,
            )
          ) {
            throw new ConflictException(`Payment cannot be captured from ${payment.status}`);
          }
          if (!acceptedQuote) throw new ConflictException('No accepted quote is attached to this payment');
          if (acceptedQuote.amountCents !== payment.amountCents || acceptedQuote.currency !== payment.currency) {
            throw new ConflictException('Payment no longer matches the accepted quote');
          }
          let escrow: EscrowTransaction | null;
          if (payment.status === PaymentStatus.PAID) {
            escrow = await tx.escrowTransaction.findUnique({ where: { paymentIntentId: payment.id } });
            if (!escrow) throw new ConflictException('Payment is already marked paid but escrow is missing; manual reconciliation is required');
          } else {
            const updated = await tx.paymentIntent.updateMany({
              where: { id: payment.id, status: { in: [PaymentStatus.CREATED, PaymentStatus.PROCESSING] } },
              data: { status: PaymentStatus.PAID },
            });
            if (updated.count !== 1) throw new ConflictException('Payment changed state during webhook processing');
            if (attempt) await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { status: 'PAID' } });
            escrow = await tx.escrowTransaction.upsert({
              where: { paymentIntentId: payment.id },
              update: {},
              create: {
                jobId: payment.jobId, proId: acceptedQuote.proId, paymentIntentId: payment.id,
                amountCents: payment.amountCents, currency: payment.currency, status: EscrowStatus.LOCKED, lockedAt: new Date(),
              },
            });
          }
          if (!escrow) throw new ConflictException('Escrow is missing after payment processing');
          await tx.job.updateMany({
            where: { id: payment.jobId, status: JobStatus.ACCEPTED },
            data: { status: JobStatus.IN_PROGRESS },
          });
          await appendCaptureLedger(tx, payment, escrow.id);
          if (!wasAlreadyPaid) {
            await this.delivery.enqueueNotification(tx, payment.job.clientId, 'PAYMENT_FUNDED', 'Payment confirmed and escrow funded', `Your payment for ${payment.job.title} was confirmed by Stitch. The job can now proceed.`, { jobId: payment.jobId, escrowId: escrow.id, paymentIntentId: payment.id });
            await this.delivery.enqueueNotification(tx, acceptedQuote.proId, 'JOB_FUNDED', 'A job is funded and ready', `The client payment for ${payment.job.title} was confirmed. You can now start the job and submit completion proof when finished.`, { jobId: payment.jobId, escrowId: escrow.id, paymentIntentId: payment.id });
          }
        }
        await tx.providerWebhookEvent.update({
          where: { provider_eventId: { provider, eventId: event.eventId } },
          data: { status: 'PROCESSED', processedAt: new Date() },
        });
        await tx.auditEvent.create({
          data: {
            userId: payment.job.clientId,
            action: 'PAYMENT_WEBHOOK_PROCESSED',
            resourceType: 'PaymentIntent',
            resourceId: payment.id,
            metadata: { provider, eventId: event.eventId, eventType: event.type, payloadHash, amountCents: payment.amountCents, currency: payment.currency },
          },
        });
        if (event.type !== 'payment.failed' && acceptedQuote) {
          await tx.auditEvent.create({
            data: {
              userId: acceptedQuote.proId,
              action: 'JOB_PAYMENT_FUNDED',
              resourceType: 'PaymentIntent',
              resourceId: payment.id,
              metadata: { jobId: payment.jobId, amountCents: payment.amountCents, currency: payment.currency },
            },
          });
        }
        return { received: true, processed: true, eventId: event.eventId };
      }, { maxWait: 5000, timeout: 15000 });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        const existing = await this.prisma.providerWebhookEvent.findUnique({
          where: { provider_eventId: { provider, eventId: event.eventId } },
        });
        if (existing && existing.payloadHash !== payloadHash) {
          throw new ConflictException('Webhook event ID was reused with a different payload');
        }
        if (existing?.status === 'PROCESSED') return { received: true, duplicate: true, eventId: event.eventId };
        if (existing?.status === 'NEEDS_REVIEW') return { received: true, needsReview: true, duplicate: true, eventId: event.eventId };
        throw new ConflictException('Webhook event is already being processed');
      }
      throw error;
    }
  }

  async history(userId: string) {
    return this.prisma.paymentIntent.findMany({
      where: { job: { clientId: userId } },
      select: { id: true, jobId: true, provider: true, providerReference: true, amountCents: true, currency: true, status: true, checkoutUrl: true, createdAt: true, updatedAt: true, job: { select: { title: true, status: true } }, escrow: { select: { id: true, status: true, confirmedAt: true, releasedAt: true } } },
      orderBy: { createdAt: 'desc' }, take: 100,
    });
  }

  async get(userId: string, id: string) {
    const payment = await this.prisma.paymentIntent.findUnique({
      where: { id },
      include: { job: true },
    });

    if (!payment || payment.job.clientId !== userId) {
      throw new NotFoundException('Payment not found');
    }

    return payment;
  }

  /**
   * Development-only payment simulator.
   * It is deliberately unavailable in production and verifies ownership.
   */
  async mockConfirm(userId: string, id: string) {
    if (this.config.get<string>('NODE_ENV') === 'production' || this.config.get<string>('PAYMENT_PROVIDER', 'stitch') !== 'stitch' || this.config.get<string>('STITCH_MODE') !== 'mock') {
      throw new ForbiddenException('Mock payments are disabled unless STITCH_MODE=mock');
    }

    const payment = await this.prisma.paymentIntent.findUnique({
      where: { id },
      include: { job: { include: { quotes: true } } },
    });

    if (!payment || payment.job.clientId !== userId) {
      throw new NotFoundException('Payment not found');
    }

    if (payment.status === PaymentStatus.PAID) {
      const existingEscrow = await this.prisma.escrowTransaction.findUnique({
        where: { paymentIntentId: payment.id },
      });
      if (!existingEscrow) throw new ConflictException('Payment is marked paid but escrow is missing; reconcile this payment');
      return { paymentIntent: payment, escrow: existingEscrow };
    }
    if (payment.status !== PaymentStatus.CREATED && payment.status !== PaymentStatus.PROCESSING) {
      throw new ConflictException('Payment is not eligible for confirmation');
    }

    const quote = payment.job.quotes.find(
      (item) => item.status === 'ACCEPTED',
    );

    if (!quote) {
      throw new BadRequestException('Accepted quote not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.paymentIntent.updateMany({
        where: { id, status: { in: [PaymentStatus.CREATED, PaymentStatus.PROCESSING] } },
        data: { status: PaymentStatus.PAID },
      });

      if (claimed.count !== 1) {
        const [currentPayment, currentEscrow] = await Promise.all([
          tx.paymentIntent.findUnique({ where: { id } }),
          tx.escrowTransaction.findUnique({ where: { paymentIntentId: id } }),
        ]);
        if (currentPayment?.status === PaymentStatus.PAID && currentEscrow) {
          return { paymentIntent: currentPayment, escrow: currentEscrow };
        }
        throw new ConflictException('Payment changed state; refresh and reconcile before retrying');
      }

      const updatedPayment = await tx.paymentIntent.findUniqueOrThrow({ where: { id } });
      const escrow = await tx.escrowTransaction.upsert({
        where: { paymentIntentId: id },
        update: {},
        create: {
          jobId: payment.jobId,
          proId: quote.proId,
          paymentIntentId: id,
          amountCents: payment.amountCents,
          currency: payment.currency,
          status: EscrowStatus.LOCKED,
          lockedAt: new Date(),
        },
      });

      await appendCaptureLedger(tx, {
        id: payment.id, jobId: payment.jobId, amountCents: payment.amountCents,
        currency: payment.currency, providerReference: payment.providerReference,
      }, escrow.id);

      // Never regress a job that advanced concurrently after payment was recorded.
      await tx.job.updateMany({
        where: { id: payment.jobId, status: JobStatus.ACCEPTED },
        data: { status: JobStatus.IN_PROGRESS },
      });

      return { paymentIntent: updatedPayment, escrow };
    });
  }
}
