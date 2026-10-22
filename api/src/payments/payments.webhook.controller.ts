import { BadRequestException, Controller, Headers, HttpCode, Post, Req, ForbiddenException } from '@nestjs/common';
import { RawBodyRequest } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { Webhook } from 'svix';
import { createHmac, createHash, timingSafeEqual } from 'crypto';
import { PaymentsService } from './payments.service';
import { PayoutService } from './payout.service';

type AnyRecord = Record<string, any>;
function amountToCents(value: unknown): number | undefined {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  if (!Number.isFinite(number) || number <= 0) return undefined;
  const cents = Math.round(number * 100);
  return Number.isSafeInteger(cents) ? cents : undefined;
  /** Paystack signs the exact raw request body with HMAC-SHA512 using the secret key. */
  @Post('paystack')
  @HttpCode(200)
  async receivePaystack(
    @Req() request: RawBodyRequest<Request>,
    @Headers('x-paystack-signature') signature?: string,
  ) {
    const secretKey = this.config.get<string>('PAYSTACK_SECRET_KEY');
    const rawBody = request.rawBody;
    if (!secretKey || !rawBody || !signature) {
      throw new ForbiddenException('Paystack webhook signature configuration or header is missing');
    }
    const expected = createHmac('sha512', secretKey).update(rawBody).digest('hex');
    const provided = Buffer.from(signature.trim().toLowerCase(), 'hex');
    const expectedBuffer = Buffer.from(expected, 'hex');
    if (provided.length !== expectedBuffer.length || !timingSafeEqual(provided, expectedBuffer)) {
      throw new ForbiddenException('Invalid Paystack webhook signature');
    }

    let payload: AnyRecord;
    try { payload = JSON.parse(rawBody.toString('utf8')) as AnyRecord; }
    catch { throw new BadRequestException('Invalid Paystack webhook JSON'); }

    const eventName = String(payload?.event || '');
    const data = payload?.data || {};
    const rawHash = createHash('sha256').update(rawBody).digest('hex');
    if (eventName.startsWith('refund.')) {
      const rawStatus = String(data.status || eventName.slice('refund.'.length)).toLowerCase();
      const mappedStatus = rawStatus === 'processed' ? 'RefundCompleted'
        : rawStatus === 'failed' ? 'RefundError'
        : rawStatus === 'needs-attention' ? 'RefundPaused'
        : rawStatus === 'pending' ? 'RefundPending' : 'RefundSubmitted';
      if (data.id == null) return { received: true, ignored: true };
      return this.payouts.handleProviderRefund({
        providerReference: String(data.id),
        status: mappedStatus,
        reason: String(data.message || ''),
      });
    }
    if (eventName !== 'charge.success') return { received: true, ignored: true, event: eventName };
    const reference = String(data.reference || '');
    const amountCents = Number(data.amount);
    const currency = String(data.currency || '').toUpperCase();
    if (!reference || reference.length > 255 || !Number.isSafeInteger(amountCents) || amountCents <= 0 || currency !== 'ZAR') {
      throw new BadRequestException('Paystack success event has invalid reference, amount, or currency');
    }
    const internalSecret = this.config.get<string>('PAYMENT_WEBHOOK_SECRET');
    if (!internalSecret || internalSecret.length < 32) {
      throw new ForbiddenException('Internal payment event secret is not configured');
    }
    const canonical = {
      eventId: `paystack_charge_success_${String(data.id || reference)}_${reference}`.slice(0, 255),
      type: 'payment.succeeded',
      data: {
        externalReference: reference,
        providerReference: reference,
        amountCents,
        currency,
        status: String(data.status || 'success'),
      },
    };
    const canonicalRaw = Buffer.from(JSON.stringify(canonical));
    const internalSignature = createHmac('sha256', internalSecret).update(canonicalRaw).digest('hex');
    const result = await this.payments.handleProviderWebhook(canonicalRaw, internalSignature, 'paystack', 'sha256', internalSecret);
    return { ...result, payloadHash: rawHash };
  }

}

/** Stitch sends Svix-signed webhook events. Redirect query parameters are never treated as payment proof. */
@Controller('payments/webhooks')
export class PaymentsWebhookController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly payouts: PayoutService,
    private readonly config: ConfigService,
  ) {}

  @Post('stitch')
  @HttpCode(200)
  async receive(
    @Req() request: RawBodyRequest<Request>,
    @Headers('svix-id') svixId?: string,
    @Headers('svix-timestamp') svixTimestamp?: string,
    @Headers('svix-signature') svixSignature?: string,
  ) {
    const secret = this.config.get<string>('STITCH_WEBHOOK_SECRET');
    if (!secret || !request.rawBody || !svixId || !svixTimestamp || !svixSignature) {
      throw new ForbiddenException('Stitch webhook signature configuration or headers are missing');
    }
    let payload: AnyRecord;
    try {
      const verifier = new Webhook(secret);
      payload = verifier.verify(request.rawBody.toString('utf8'), {
        'svix-id': svixId, 'svix-timestamp': svixTimestamp, 'svix-signature': svixSignature,
      }) as AnyRecord;
    } catch {
      throw new ForbiddenException('Invalid Stitch webhook signature');
    }

    const data = payload?.data?.client;
    const paymentNode = data?.paymentInitiationRequests?.node;
    const payoutNode = data?.disbursements?.node;
    const refundNode = data?.refunds?.node;
    if (payoutNode?.id && payoutNode?.status?.__typename) {
      return this.payouts.handleVerifiedStitchWebhook({
        eventId: svixId, eventType: 'disbursement', payloadHash: createHash('sha256').update(request.rawBody!).digest('hex'),
        providerReference: String(payoutNode.id), nonce: payoutNode.nonce ? String(payoutNode.nonce) : undefined, status: String(payoutNode.status.__typename),
        reason: String(payoutNode.status.disbursementErrorReason || payoutNode.status.disbursementPausedReason || ''),
      });
    }
    if (refundNode?.id && refundNode?.status?.__typename) {
      return this.payouts.handleVerifiedStitchWebhook({
        eventId: svixId, eventType: 'refund', payloadHash: createHash('sha256').update(request.rawBody!).digest('hex'),
        providerReference: String(refundNode.id), nonce: refundNode.nonce ? String(refundNode.nonce) : undefined, status: String(refundNode.status.__typename),
        reason: String(refundNode.reason || refundNode.status.reason || ''),
      });
    }
    if (!paymentNode?.id) return { received: true, ignored: true, eventId: svixId };
    const state = String(paymentNode.state?.__typename || '');
    const status = state === 'PaymentInitiationRequestCompleted' ? 'payment.succeeded' :
      ['PaymentInitiationRequestCancelled', 'PaymentInitiationRequestExpired'].includes(state) ? 'payment.failed' : '';
    if (!status) return { received: true, ignored: true, eventId: svixId };
    const amountCents = amountToCents(paymentNode.state?.amount?.quantity ?? paymentNode.amount?.quantity ?? paymentNode.amount);
    const currency = String(paymentNode.state?.amount?.currency ?? paymentNode.amount?.currency ?? paymentNode.currency ?? '').toUpperCase();
    const canonical = {
      eventId: svixId,
      type: status,
      data: {
        externalReference: String(paymentNode.externalReference || ''),
        providerReference: paymentNode.id,
        ...(amountCents ? { amountCents } : {}),
        ...(currency ? { currency } : {}),
        status: state,
      },
    };
    const raw = Buffer.from(JSON.stringify(canonical));
    const internalSecret = this.config.get<string>('PAYMENT_WEBHOOK_SECRET');
    if (!internalSecret) throw new ForbiddenException('Internal payment event secret is not configured');
    const signature = createHmac('sha256', internalSecret).update(raw).digest('hex');
    return this.payments.handleProviderWebhook(raw, signature);
  }
}
