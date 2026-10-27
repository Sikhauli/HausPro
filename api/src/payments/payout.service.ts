import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DistributedCron } from '../common/scheduler/distributed-cron.decorator';
import { EscrowStatus, JobStatus, Role, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { BankService } from '../bank/bank.service';
import { PrismaService } from '../prisma/prisma.service';
import { StitchService } from './stitch.service';
import { PaystackService } from './paystack.service';
import { DeliveryService } from '../delivery/delivery.service';

const RESTORABLE_ESCROW_STATUSES: EscrowStatus[] = [
  EscrowStatus.LOCKED,
  EscrowStatus.PROOF_SUBMITTED,
  EscrowStatus.CONFIRMED,
];

@Injectable()
export class PayoutService {
  private readonly logger = new Logger(PayoutService.name);
  constructor(private readonly prisma: PrismaService, private readonly bank: BankService, private readonly stitch: StitchService, private readonly config: ConfigService, private readonly delivery: DeliveryService, private readonly paystack: PaystackService) {}

  private payoutAmounts(grossCents: number) {
    const basisPoints = this.config.get<number>('PLATFORM_FEE_BPS', 0);
    if (!Number.isInteger(basisPoints) || basisPoints < 0 || basisPoints > 3000) throw new BadRequestException('PLATFORM_FEE_BPS must be configured between 0 and 3000 before payouts');
    const platformFeeCents = Math.round(grossCents * basisPoints / 10_000);
    const amountCents = grossCents - platformFeeCents;
    if (amountCents <= 0) throw new BadRequestException('Platform fee leaves no payable amount');
    return { amountCents, platformFeeCents };
  }

  /** Auto-confirm proof only after the configured review window; disputes still block payout. */
  @DistributedCron('*/5 * * * *', 'payments.auto-confirm-proof')
  async autoConfirmExpiredProof() {
    const reviewHours = this.config.get<number>('ESCROW_PROOF_REVIEW_HOURS', 48);
    const cutoff = new Date(Date.now() - reviewHours * 60 * 60_000);
    const candidates = await this.prisma.escrowTransaction.findMany({
      where: { status: EscrowStatus.PROOF_SUBMITTED, proofSubmittedAt: { lte: cutoff } },
      include: { job: { select: { id: true, clientId: true, title: true } } },
      orderBy: { proofSubmittedAt: 'asc' }, take: 50,
    });
    for (const escrow of candidates) {
      await this.prisma.$transaction(async (tx) => {
        const now = new Date();
        const changed = await tx.escrowTransaction.updateMany({
          where: { id: escrow.id, status: EscrowStatus.PROOF_SUBMITTED, proofSubmittedAt: { lte: cutoff } },
          data: { status: EscrowStatus.CONFIRMED, confirmedAt: now, autoReleaseAt: new Date(now.getTime() + this.config.get<number>('ESCROW_AUTO_RELEASE_HOURS', 72) * 60 * 60_000) },
        });
        if (!changed.count) return;
        await tx.chat.deleteMany({ where: { jobId: escrow.jobId } });
        await tx.job.updateMany({ where: { id: escrow.jobId, status: JobStatus.AWAITING_CONFIRMATION }, data: { status: JobStatus.COMPLETED } });
        await tx.auditEvent.create({ data: { userId: escrow.job.clientId, action: 'ESCROW_AUTO_CONFIRMED_AFTER_REVIEW_WINDOW', resourceType: 'EscrowTransaction', resourceId: escrow.id, metadata: { jobId: escrow.jobId, reviewHours, autoReleaseAt: new Date(now.getTime() + this.config.get<number>('ESCROW_AUTO_RELEASE_HOURS', 72) * 60 * 60_000).toISOString() } } });
        await this.delivery.enqueueNotification(tx, escrow.job.clientId, 'ESCROW_AUTO_CONFIRMED', 'Completion was automatically confirmed', `No decision was received for ${escrow.job.title} within ${reviewHours} hours. Completion was automatically confirmed. A dispute can still be reviewed under Haus Pro policy before payout.`, { jobId: escrow.jobId, escrowId: escrow.id });
        await this.delivery.enqueueNotification(tx, escrow.proId, 'ESCROW_AUTO_CONFIRMED', 'Completion was automatically confirmed', `Completion for ${escrow.job.title} was automatically confirmed. Payout remains subject to the release window, dispute checks, bank-account hold, and provider settlement.`, { jobId: escrow.jobId, escrowId: escrow.id });
      });
    }
  }

  @DistributedCron('*/5 * * * *', 'payments.ledger-reconciliation')
  async refreshLedgerReconciliationSnapshot() {
    // Aggregate inside PostgreSQL. Materializing one row per journal in Node grows
    // with the lifetime of the ledger and can exhaust worker memory at scale.
    const [currencyRows, unbalancedRows] = await Promise.all([
      this.prisma.$queryRaw<Array<{ currency: string; debits: bigint; credits: bigint }>>`
        SELECT "currency",
          COALESCE(SUM(CASE WHEN "direction" = 'DEBIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "debits",
          COALESCE(SUM(CASE WHEN "direction" = 'CREDIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "credits"
        FROM "LedgerEntry"
        GROUP BY "currency"
        ORDER BY "currency" ASC
      `,
      this.prisma.$queryRaw<Array<{ journalId: string; currency: string; debits: bigint; credits: bigint }>>`
        SELECT "journalId", "currency",
          COALESCE(SUM(CASE WHEN "direction" = 'DEBIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "debits",
          COALESCE(SUM(CASE WHEN "direction" = 'CREDIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "credits"
        FROM "LedgerEntry"
        GROUP BY "journalId", "currency"
        HAVING COALESCE(SUM(CASE WHEN "direction" = 'DEBIT' THEN "amountCents" ELSE -"amountCents" END), 0) <> 0
        ORDER BY MIN("createdAt") ASC
        LIMIT 100
      `,
    ]);

    const byCurrency: Record<string, { debits: number; credits: number; balanced: boolean }> = {};
    for (const row of currencyRows) {
      const debits = Number(row.debits);
      const credits = Number(row.credits);
      byCurrency[row.currency] = { debits, credits, balanced: debits === credits };
    }
    const unbalancedJournals = unbalancedRows.map((row) => {
      const debits = Number(row.debits);
      const credits = Number(row.credits);
      return { journalId: row.journalId, currency: row.currency, debits, credits, differenceCents: debits - credits };
    });
    if (unbalancedJournals.length) {
      this.logger.error(`ledger.reconciliation unbalancedJournalsAtLeast=${unbalancedJournals.length} sample=${JSON.stringify(unbalancedJournals.slice(0, 5))}`);
    }

    await this.prisma.ledgerReconciliationSnapshot.upsert({
      where: { id: 'global' },
      create: {
        id: 'global',
        byCurrency: byCurrency as Prisma.InputJsonValue,
        unbalancedJournals: unbalancedJournals as Prisma.InputJsonValue,
      },
      update: {
        byCurrency: byCurrency as Prisma.InputJsonValue,
        unbalancedJournals: unbalancedJournals as Prisma.InputJsonValue,
      },
    });
  }

  @DistributedCron('*/30 * * * * *', 'payments.schedule-payouts')
  async scheduleEligiblePayouts() {
    if (this.config.get<string>('PAYSTACK_PAYOUTS_ENABLED') !== 'true') return;
    const hours = this.config.get<number>('ESCROW_AUTO_RELEASE_HOURS', 72);
    const cutoff = new Date(Date.now() - hours * 60 * 60_000);
    const candidates = await this.prisma.escrowTransaction.findMany({
      where: { status: EscrowStatus.CONFIRMED, OR: [
        { autoReleaseAt: { not: null, lte: new Date() } },
        { autoReleaseAt: null, confirmedAt: { lte: cutoff } },
      ] },
      include: { job: { include: { disputes: { where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } } } } }, pro: { include: { bankAccount: true } } },
      orderBy: { confirmedAt: 'asc' }, take: 20,
    });
    for (const escrow of candidates) {
      if (escrow.job.disputes.length || !escrow.pro.bankAccount || !escrow.pro.bankAccount.accountTypeConfirmedAt ||
        !escrow.pro.bankAccount.paystackRecipientCode || !escrow.pro.bankAccount.paystackAccountVerifiedAt ||
        (escrow.pro.bankAccount.payoutHoldUntil && escrow.pro.bankAccount.payoutHoldUntil > new Date()) || escrow.currency !== 'ZAR') continue;
      const exists = await this.prisma.payoutTransfer.findUnique({ where: { escrowId: escrow.id } });
      if (!exists) {
        const nonce = `hauspro-${escrow.id}-${randomUUID()}`;
        const payoutAmounts = this.payoutAmounts(escrow.amountCents);
        const claimed = await this.prisma.$transaction(async (tx) => {
          const changed = await tx.escrowTransaction.updateMany({ where: { id: escrow.id, status: EscrowStatus.CONFIRMED }, data: { status: EscrowStatus.PAYOUT_PENDING } });
          if (!changed.count) return false;
          await tx.payoutTransfer.create({ data: { escrowId: escrow.id, jobId: escrow.jobId, proId: escrow.proId, nonce, amountCents: payoutAmounts.amountCents, platformFeeCents: payoutAmounts.platformFeeCents, currency: escrow.currency, status: 'QUEUED' } });
          return true;
        });
        if (!claimed) continue;
      }
    }
    await this.processQueuedPayouts();
  }

  @DistributedCron('*/5 * * * *', 'payments.requeue-bank-hold')
  async requeuePayoutsAfterBankHold() {
    if (this.config.get<string>('PAYSTACK_PAYOUTS_ENABLED') !== 'true') return;
    const blocked = await this.prisma.payoutTransfer.findMany({
      where: { status: 'NEEDS_REVIEW', failureReason: 'Payout is on hold after bank-detail change' },
      include: {
        escrow: {
          include: {
            pro: { include: { bankAccount: true } },
            job: {
              include: {
                disputes: { where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } } },
              },
            },
          },
        },
      },
      take: 50,
      orderBy: { updatedAt: 'asc' },
    });
    for (const transfer of blocked) {
      const escrow = transfer.escrow;
      const account = escrow.pro.bankAccount;
      if (escrow.status !== EscrowStatus.CONFIRMED || !account?.accountTypeConfirmedAt ||
          !account.paystackRecipientCode || !account.paystackAccountVerifiedAt ||
          !account.payoutHoldUntil || account.payoutHoldUntil > new Date() ||
          escrow.job.disputes.length || escrow.currency !== 'ZAR') continue;
      await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.escrowTransaction.updateMany({
          where: { id: escrow.id, status: EscrowStatus.CONFIRMED },
          data: { status: EscrowStatus.PAYOUT_PENDING },
        });
        if (!claimed.count) return;
        await tx.payoutTransfer.updateMany({
          where: { id: transfer.id, status: 'NEEDS_REVIEW', failureReason: 'Payout is on hold after bank-detail change' },
          data: { status: 'QUEUED', failureReason: null, nextAttemptAt: new Date() },
        });
        await tx.auditEvent.create({
          data: {
            userId: transfer.proId,
            action: 'PAYOUT_REQUEUED_AFTER_BANK_HOLD',
            resourceType: 'PayoutTransfer',
            resourceId: transfer.id,
            metadata: { escrowId: escrow.id, bankHoldUntil: account.payoutHoldUntil?.toISOString() ?? null },
          },
        });
      });
    }
  }

  @DistributedCron('*/45 * * * * *', 'payments.process-payouts')
  async processQueuedPayouts() {
    if (this.config.get<string>('PAYSTACK_PAYOUTS_ENABLED') !== 'true') return;
    const transfers = await this.prisma.payoutTransfer.findMany({ where: { status: 'QUEUED', nextAttemptAt: { lte: new Date() } }, take: 10, orderBy: { createdAt: 'asc' } });
    for (const transfer of transfers) {
      const providerReference = this.paystack.transferReferenceForNonce(transfer.nonce);
      const claim = await this.prisma.payoutTransfer.updateMany({
        where: { id: transfer.id, status: 'QUEUED' },
        data: { status: 'SUBMITTING', providerReference, attempts: { increment: 1 } },
      });
      if (!claim.count) continue;
      const escrow = await this.prisma.escrowTransaction.findUnique({
        where: { id: transfer.escrowId },
        include: { pro: { include: { bankAccount: true } }, job: { include: { disputes: { where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } } } } } },
      });
      const account = escrow?.pro.bankAccount;
      const resolutionDispute = transfer.resolutionDisputeId ? escrow?.job.disputes.find((d) => d.id === transfer.resolutionDisputeId && d.status === 'UNDER_REVIEW') : undefined;
      if (!escrow || escrow.status !== EscrowStatus.PAYOUT_PENDING || !account || !account.accountTypeConfirmedAt ||
          !account.paystackRecipientCode || !account.paystackAccountVerifiedAt ||
          (account.payoutHoldUntil && account.payoutHoldUntil > new Date()) ||
          (escrow.job.disputes.length > 0 && !resolutionDispute) || transfer.currency !== 'ZAR') {
        const configurationBlocked = Boolean(escrow && (!account || !account.accountTypeConfirmedAt || !account.paystackRecipientCode || !account.paystackAccountVerifiedAt));
        const failureReason = !account?.accountTypeConfirmedAt ? 'Professional must confirm the payout account type'
          : !account?.paystackRecipientCode || !account.paystackAccountVerifiedAt ? 'Professional must verify the payout account with Paystack'
          : account?.payoutHoldUntil && account.payoutHoldUntil > new Date() ? 'Payout is on hold after bank-detail change'
          : !escrow ? 'Escrow is missing' : 'Payout eligibility changed before submission';
        await this.prisma.payoutTransfer.update({ where: { id: transfer.id }, data: { status: configurationBlocked ? 'BLOCKED_CONFIG' : 'NEEDS_REVIEW', failureReason } });
        if (escrow && escrow.status === EscrowStatus.PAYOUT_PENDING) {
          const restoreStatus = resolutionDispute ? EscrowStatus.DISPUTED : escrow.job.disputes.length ? EscrowStatus.PAYOUT_PENDING : EscrowStatus.CONFIRMED;
          if (restoreStatus !== EscrowStatus.PAYOUT_PENDING) await this.prisma.escrowTransaction.updateMany({ where: { id: escrow.id, status: EscrowStatus.PAYOUT_PENDING }, data: { status: restoreStatus } });
        }
        continue;
      }
      try {
        const result = await this.paystack.initiateTransfer({ nonce: transfer.nonce, amountCents: transfer.amountCents, currency: transfer.currency, recipientCode: account.paystackRecipientCode, reason: `HausPro payout ${transfer.jobId}` });
        await this.handleProviderDisbursement({ provider: 'paystack', providerReference: result.providerReference, nonce: transfer.nonce, status: this.mapPaystackTransferStatus(result.status), amountCents: transfer.amountCents, currency: transfer.currency });
      } catch (error) {
        try {
          const existing = await this.paystack.verifyTransfer(providerReference);
          if (existing) {
            if (existing.amount !== transfer.amountCents || String(existing.currency).toUpperCase() !== transfer.currency) {
              await this.prisma.payoutTransfer.update({ where: { id: transfer.id }, data: { status: 'SETTLED_REVIEW', failureReason: 'Paystack transfer amount/currency mismatch; finance review required' } });
              await this.prisma.auditEvent.create({ data: { action: 'PAYSTACK_TRANSFER_MISMATCH', resourceType: 'PayoutTransfer', resourceId: transfer.id, metadata: { providerReference, expectedAmountCents: transfer.amountCents, actualAmountCents: existing.amount ?? null, expectedCurrency: transfer.currency, actualCurrency: existing.currency ?? null } } });
              continue;
            }
            await this.handleProviderDisbursement({ provider: 'paystack', providerReference, nonce: transfer.nonce, status: this.mapPaystackTransferStatus(String(existing.status || 'pending')), amountCents: existing.amount, currency: existing.currency });
            continue;
          }
        } catch {
          await this.prisma.payoutTransfer.update({ where: { id: transfer.id }, data: { status: 'SUBMITTED', providerReference, failureReason: 'Paystack transfer submission outcome is ambiguous; reconciliation required' } });
          this.logger.error(`paystack.payout_ambiguous transfer=${transfer.id}`);
          continue;
        }
        const attempts = transfer.attempts + 1;
        const terminal = attempts >= 8;
        await this.prisma.payoutTransfer.update({ where: { id: transfer.id }, data: {
          status: terminal ? 'NEEDS_REVIEW' : 'QUEUED', providerReference,
          failureReason: error instanceof Error ? error.message.slice(0, 400) : 'Paystack transfer submission failed',
          nextAttemptAt: new Date(Date.now() + Math.min(6 * 60 * 60_000, 30_000 * 2 ** Math.min(attempts, 9))),
        } });
        this.logger.error(`paystack.payout_submission_failed transfer=${transfer.id} attempt=${attempts}`);
      }
    }
  }


  async handleVerifiedStitchWebhook(event: { eventId: string; eventType: 'disbursement' | 'refund'; payloadHash: string; providerReference: string; nonce?: string; status: string; reason?: string }) {
    let record = await this.prisma.providerWebhookEvent.findUnique({ where: { provider_eventId: { provider: 'stitch', eventId: event.eventId } } });
    if (record?.status === 'PROCESSED' || record?.status === 'IGNORED') return { received: true, duplicate: true, eventId: event.eventId };
    if (record?.status === 'PROCESSING' && record.updatedAt.getTime() > Date.now() - 2 * 60_000) return { received: true, processing: true, eventId: event.eventId };
    if (!record) {
      try {
        record = await this.prisma.providerWebhookEvent.create({ data: { provider: 'stitch', eventId: event.eventId, eventType: event.eventType, payloadHash: event.payloadHash, status: 'PROCESSING' } });
      } catch (error) {
        record = await this.prisma.providerWebhookEvent.findUnique({ where: { provider_eventId: { provider: 'stitch', eventId: event.eventId } } });
        if (record?.status === 'PROCESSED' || record?.status === 'IGNORED') return { received: true, duplicate: true, eventId: event.eventId };
    if (record?.status === 'PROCESSING' && record.updatedAt.getTime() > Date.now() - 2 * 60_000) return { received: true, processing: true, eventId: event.eventId };
        if (!record) throw error;
      }
    }
    await this.prisma.providerWebhookEvent.update({ where: { id: record.id }, data: { status: 'PROCESSING', payloadHash: event.payloadHash, failureReason: null } });
    try {
      const result = event.eventType === 'disbursement'
        ? await this.handleProviderDisbursement({ providerReference: event.providerReference, nonce: event.nonce, status: event.status, reason: event.reason })
        : await this.handleProviderRefund({ providerReference: event.providerReference, nonce: event.nonce, status: event.status, reason: event.reason });
      const ignored = 'ignored' in result && result.ignored === true;
      if (ignored) {
        await this.prisma.auditEvent.create({ data: { action: `UNMATCHED_STITCH_${event.eventType.toUpperCase()}_WEBHOOK`, resourceType: 'ProviderWebhookEvent', resourceId: event.eventId, metadata: { providerReference: event.providerReference, nonce: event.nonce || null, status: event.status } } });
      }
      await this.prisma.providerWebhookEvent.update({ where: { id: record.id }, data: { status: ignored ? 'IGNORED' : 'PROCESSED', processedAt: new Date() } });
      return { ...result, eventId: event.eventId };
    } catch (error) {
      await this.prisma.providerWebhookEvent.update({ where: { id: record.id }, data: { status: 'FAILED', failureReason: error instanceof Error ? error.message.slice(0, 500) : 'Provider event processing failed' } });
      throw error;
    }
  }

  @DistributedCron('*/5 * * * *', 'payments.reconcile-payouts')
  async reconcileSubmittedPayouts() {
    if (this.config.get<string>('PAYSTACK_PAYOUTS_ENABLED') !== 'true') return;
    const stale = await this.prisma.payoutTransfer.findMany({
      where: { status: { in: ['SUBMITTING', 'SUBMITTED', 'SETTLED_REVIEW', 'PAUSED', 'NEEDS_REVIEW'] }, updatedAt: { lt: new Date(Date.now() - 60_000) } },
      take: 25, orderBy: { updatedAt: 'asc' },
    });
    for (const transfer of stale) {
      const reference = transfer.providerReference || this.paystack.transferReferenceForNonce(transfer.nonce);
      try {
        const result = await this.paystack.verifyTransfer(reference);
        if (!result) {
          // Recover a worker crash after the claim but before the provider response.
          // Reuse the deterministic provider reference to prevent duplicate transfers.
          if (transfer.status === 'SUBMITTING') {
            await this.prisma.payoutTransfer.updateMany({
              where: { id: transfer.id, status: 'SUBMITTING', providerReference: reference },
              data: { status: 'QUEUED', failureReason: 'No Paystack transfer found during reconciliation; safe retry uses the same reference', nextAttemptAt: new Date() },
            });
          }
          continue;
        }
        if (result.amount !== transfer.amountCents || String(result.currency).toUpperCase() !== transfer.currency) {
          await this.prisma.payoutTransfer.update({ where: { id: transfer.id }, data: { status: 'SETTLED_REVIEW', failureReason: 'Paystack reconciliation amount/currency mismatch' } });
          await this.prisma.auditEvent.create({ data: { action: 'PAYSTACK_TRANSFER_RECONCILIATION_MISMATCH', resourceType: 'PayoutTransfer', resourceId: transfer.id, metadata: { providerReference: reference, expectedAmountCents: transfer.amountCents, actualAmountCents: result.amount ?? null, expectedCurrency: transfer.currency, actualCurrency: result.currency ?? null } } });
          continue;
        }
        await this.handleProviderDisbursement({ provider: 'paystack', providerReference: reference, nonce: transfer.nonce, status: this.mapPaystackTransferStatus(String(result.status || 'pending')), amountCents: result.amount, currency: result.currency });
      } catch {
        this.logger.warn(`paystack.payout_reconciliation_deferred transfer=${transfer.id}`);
      }
    }
  }


  private mapPaystackTransferStatus(status: string): string {
    switch (status.toLowerCase()) {
      case 'success': return 'DisbursementCompleted';
      case 'failed': return 'DisbursementError';
      case 'reversed': return 'DisbursementReversed';
      case 'otp': return 'DisbursementPaused';
      case 'pending':
      case 'processing':
      default: return 'DisbursementPending';
    }
  }

  async handleProviderDisbursement(event: { providerReference: string; nonce?: string; status: string; reason?: string; provider?: 'paystack' | 'legacy'; amountCents?: number; currency?: string }) {
    const transfer = await this.prisma.payoutTransfer.findFirst({ where: { OR: [{ providerReference: event.providerReference }, ...(event.nonce ? [{ nonce: event.nonce }] : [])] } });
    if (!transfer) return { received: true, ignored: true };
    if (event.provider === 'paystack' && (event.amountCents !== transfer.amountCents || String(event.currency || '').toUpperCase() !== transfer.currency)) {
      await this.prisma.payoutTransfer.update({ where: { id: transfer.id }, data: { status: 'SETTLED_REVIEW', failureReason: 'Paystack payout webhook amount/currency missing or mismatched' } });
      await this.prisma.auditEvent.create({ data: { action: 'PAYSTACK_PAYOUT_WEBHOOK_MISMATCH', resourceType: 'PayoutTransfer', resourceId: transfer.id, metadata: {
        providerReference: event.providerReference, expectedAmountCents: transfer.amountCents, actualAmountCents: event.amountCents ?? null,
        expectedCurrency: transfer.currency, actualCurrency: event.currency ?? null,
      } } });
      return { received: true, needsReview: true };
    }
    if (transfer.status === 'REVERSED' && event.status !== 'DisbursementReversed') return { received: true, ignored: true };
    if (['FAILED', 'BLOCKED_CONFIG', 'SUPERSEDED'].includes(transfer.status) && event.status === 'DisbursementCompleted') {
      await this.prisma.$transaction(async (tx) => {
        await tx.payoutTransfer.update({ where: { id: transfer.id }, data: { providerReference: event.providerReference, status: 'SETTLED_REVIEW', failureReason: 'Provider reported completion after a previously final/non-submitted state' } });
        await tx.escrowTransaction.updateMany({ where: { id: transfer.escrowId, status: EscrowStatus.CONFIRMED }, data: { status: EscrowStatus.PAYOUT_PENDING } });
        await tx.auditEvent.create({ data: { action: 'CONTRADICTORY_PAYOUT_PROVIDER_STATUS', resourceType: 'PayoutTransfer', resourceId: transfer.id, metadata: { providerReference: event.providerReference, nonce: event.nonce || null, currentStatus: transfer.status, providerStatus: event.status } } });
      });
      return { received: true, needsReview: true };
    }
    if (transfer.status === 'SETTLED' && !['DisbursementCompleted', 'DisbursementReversed'].includes(event.status)) return { received: true, ignored: true };
    if (event.status === 'DisbursementCompleted') {
      await this.prisma.payoutTransfer.update({ where: { id: transfer.id }, data: { providerReference: event.providerReference, status: 'SETTLED', settledAt: new Date(), failureReason: null } });
      try {
        await this.settle(transfer.id, event.providerReference);
      } catch (error) {
        await this.prisma.payoutTransfer.update({ where: { id: transfer.id }, data: { status: 'SETTLED_REVIEW', failureReason: error instanceof Error ? error.message.slice(0, 400) : 'Settlement state requires finance review' } });
        await this.prisma.auditEvent.create({ data: { action: 'PAYOUT_SETTLEMENT_REQUIRES_REVIEW', resourceType: 'PayoutTransfer', resourceId: transfer.id, metadata: { providerReference: event.providerReference, reason: error instanceof Error ? error.message.slice(0, 300) : 'Unknown settlement error' } } });
        return { received: true, needsReview: true };
      }
    } else if (['DisbursementPending', 'DisbursementSubmitted', 'DisbursementPaused'].includes(event.status)) {
      await this.prisma.payoutTransfer.update({ where: { id: transfer.id }, data: { providerReference: event.providerReference, status: event.status === 'DisbursementPaused' ? 'PAUSED' : 'SUBMITTED', failureReason: event.reason?.slice(0, 400) || null } });
    } else if (['DisbursementError', 'DisbursementReversed', 'DisbursementCancelled'].includes(event.status)) {
      await this.prisma.payoutTransfer.update({ where: { id: transfer.id }, data: { providerReference: event.providerReference, status: event.status === 'DisbursementReversed' ? 'REVERSED' : 'FAILED', failureReason: event.reason?.slice(0, 400) || event.status } });
      const escrow = await this.prisma.escrowTransaction.findUnique({ where: { id: transfer.escrowId } });
      if (event.status === 'DisbursementReversed' && escrow?.status === EscrowStatus.RELEASED) {
        await this.prisma.$transaction(async (tx) => {
          await tx.escrowTransaction.update({ where: { id: escrow.id }, data: { status: EscrowStatus.PAYOUT_REVERSED } });
          await tx.job.update({ where: { id: escrow.jobId }, data: { status: JobStatus.DISPUTED } });
          await tx.ledgerEntry.createMany({ data: [
            { idempotencyKey: `payout:${transfer.id}:reversal:liability`, journalId: `payout:${transfer.id}:reversal`, type: 'REVERSAL', accountCode: 'ESCROW_LIABILITY', direction: 'CREDIT', jobId: transfer.jobId, escrowId: escrow.id, amountCents: escrow.amountCents, currency: transfer.currency, providerReference: event.providerReference },
            { idempotencyKey: `payout:${transfer.id}:reversal:clearing`, journalId: `payout:${transfer.id}:reversal`, type: 'REVERSAL', accountCode: 'PROVIDER_CLEARING', direction: 'DEBIT', jobId: transfer.jobId, escrowId: escrow.id, amountCents: transfer.amountCents, currency: transfer.currency, providerReference: event.providerReference },
            ...(transfer.platformFeeCents > 0 ? [{ idempotencyKey: `payout:${transfer.id}:reversal:platform-fee`, journalId: `payout:${transfer.id}:reversal`, type: 'REVERSAL' as const, accountCode: 'PLATFORM_REVENUE', direction: 'DEBIT' as const, jobId: transfer.jobId, escrowId: escrow.id, amountCents: transfer.platformFeeCents, currency: transfer.currency, providerReference: event.providerReference }] : []),
          ], skipDuplicates: true });
          await tx.auditEvent.create({ data: { action: 'PAYOUT_REVERSED_BY_PROVIDER', resourceType: 'PayoutTransfer', resourceId: transfer.id, metadata: { escrowId: escrow.id, providerReference: event.providerReference, reason: event.reason || null } } });
          await this.delivery.enqueueNotification(tx, transfer.proId, 'PAYOUT_REVERSED', 'Payout was reversed by the bank', 'The provider reported a payout reversal. Haus Pro operations has been alerted for reconciliation.', { jobId: transfer.jobId, escrowId: escrow.id, payoutTransferId: transfer.id });
        });
      } else {
        // A failed payout returns to DISPUTED when a dispute is active; otherwise it can be reviewed/retried from CONFIRMED.
        const activeDispute = await this.prisma.dispute.findFirst({ where: { jobId: transfer.jobId, status: { in: ['OPEN', 'UNDER_REVIEW'] } }, select: { id: true } });
        const restoreStatus = transfer.resolutionDisputeId || activeDispute ? EscrowStatus.DISPUTED : EscrowStatus.CONFIRMED;
        await this.prisma.escrowTransaction.updateMany({ where: { id: transfer.escrowId, status: EscrowStatus.PAYOUT_PENDING }, data: { status: restoreStatus } });
      }
    }
    return { received: true, processed: true };
  }

  async listPayoutsForProfessional(userId: string) {
    return this.prisma.payoutTransfer.findMany({ where: { proId: userId }, select: { id: true, jobId: true, amountCents: true, currency: true, status: true, failureReason: true, submittedAt: true, settledAt: true, createdAt: true, updatedAt: true }, orderBy: { createdAt: 'desc' }, take: 100 });
  }

  async listRefundsForClient(userId: string) {
    return this.prisma.refundTransfer.findMany({ where: { jobId: { in: (await this.prisma.job.findMany({ where: { clientId: userId }, select: { id: true } })).map((job) => job.id) } }, select: { id: true, disputeId: true, jobId: true, amountCents: true, currency: true, status: true, failureReason: true, settledAt: true, createdAt: true, updatedAt: true }, orderBy: { createdAt: 'desc' }, take: 100 });
  }

  async retryFailedPayout(actorId: string, transferId: string) {
    await this.ensureAdmin(actorId);
    const transfer = await this.prisma.payoutTransfer.findUnique({ where: { id: transferId } });
    if (!transfer || !['FAILED', 'BLOCKED_CONFIG'].includes(transfer.status)) throw new BadRequestException('Only provider-confirmed failures or configuration-blocked payouts can be retried; reconcile ambiguous payouts first');
    const escrow = await this.prisma.escrowTransaction.findUnique({ where: { id: transfer.escrowId }, include: { job: { include: { disputes: { where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } } } } }, pro: { include: { bankAccount: true } } } });
    if (!escrow || escrow.status !== EscrowStatus.CONFIRMED || escrow.job.disputes.length) throw new BadRequestException('Escrow must be confirmed with no active dispute before retrying a payout');
    if (!escrow.pro.bankAccount?.accountTypeConfirmedAt || !escrow.pro.bankAccount.paystackRecipientCode || !escrow.pro.bankAccount.paystackAccountVerifiedAt) throw new BadRequestException('Professional must confirm and verify Paystack payout bank details before retrying');
    if (escrow.pro.bankAccount.payoutHoldUntil && escrow.pro.bankAccount.payoutHoldUntil > new Date()) throw new BadRequestException('Payout is temporarily held after bank-detail changes');
    if (this.config.get<string>('PAYSTACK_PAYOUTS_ENABLED') !== 'true') throw new BadRequestException('Paystack payouts are disabled unless explicitly enabled in test mode');
    const nonce = `hauspro-payout-retry-${transfer.id}-${randomUUID()}`;
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.escrowTransaction.updateMany({ where: { id: escrow.id, status: EscrowStatus.CONFIRMED }, data: { status: EscrowStatus.PAYOUT_PENDING } });
      if (!changed.count) throw new BadRequestException('Escrow changed state; refresh before retrying');
      await tx.payoutTransfer.update({ where: { id: transfer.id }, data: { nonce, providerReference: null, status: 'QUEUED', failureReason: null, attempts: 0, nextAttemptAt: new Date(), submittedAt: null, settledAt: null } });
      await tx.auditEvent.create({ data: { userId: actorId, action: 'PAYOUT_RETRY_APPROVED', resourceType: 'PayoutTransfer', resourceId: transfer.id, metadata: { escrowId: escrow.id, nonce } } });
    });
    await this.processQueuedPayouts();
    return { accepted: true, message: 'Payout retry queued with a new idempotency nonce after a provider-confirmed failure.' };
  }

  private async requireSecondApproval(actorId: string, dispute: any, amountCents: number, action: 'RELEASE' | 'REFUND' | 'NO_ACTION') {
    const threshold = this.config.get<number>('ADMIN_DUAL_APPROVAL_THRESHOLD_CENTS', 10_000_000);
    if (!Number.isSafeInteger(threshold) || (threshold as number) < 10_000) throw new BadRequestException('ADMIN_DUAL_APPROVAL_THRESHOLD_CENTS must be configured before dispute resolution');
    if (amountCents < (threshold as number)) return true;
    if (dispute.resolutionApprovedById) {
      if (dispute.resolutionApprovalAction !== action) throw new BadRequestException(`A first approval already exists for ${dispute.resolutionApprovalAction}; use the same resolution action or escalate to finance`);
      if (dispute.resolutionApprovedById === actorId) throw new ForbiddenException('A different administrator must provide the second approval');
      await this.prisma.auditEvent.create({ data: { userId: actorId, action: 'DISPUTE_DUAL_APPROVAL_SECOND', resourceType: 'Dispute', resourceId: dispute.id, metadata: { firstApproverId: dispute.resolutionApprovedById, secondApproverId: actorId, resolutionAction: action, amountCents } } });
      return true;
    }
    const claimed = await this.prisma.dispute.updateMany({ where: { id: dispute.id, status: 'UNDER_REVIEW', resolutionApprovedById: null }, data: { resolutionApprovalAction: action, resolutionApprovedById: actorId, resolutionApprovedAt: new Date() } });
    if (claimed.count) {
      await this.prisma.auditEvent.create({ data: { userId: actorId, action: 'DISPUTE_DUAL_APPROVAL_FIRST', resourceType: 'Dispute', resourceId: dispute.id, metadata: { firstApproverId: actorId, resolutionAction: action, amountCents, thresholdCents: threshold } } });
      return false;
    }
    const latest = await this.prisma.dispute.findUnique({ where: { id: dispute.id } });
    if (!latest?.resolutionApprovedById || latest.resolutionApprovalAction !== action) throw new BadRequestException('Dispute approval state changed; refresh and retry');
    if (latest.resolutionApprovedById === actorId) throw new ForbiddenException('A different administrator must provide the second approval');
    await this.prisma.auditEvent.create({ data: { userId: actorId, action: 'DISPUTE_DUAL_APPROVAL_SECOND', resourceType: 'Dispute', resourceId: dispute.id, metadata: { firstApproverId: latest.resolutionApprovedById, secondApproverId: actorId, resolutionAction: action, amountCents } } });
    return true;
  }

  private async ensureAdmin(actorId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: actorId }, select: { role: true } });
    if (user?.role !== Role.ADMIN) throw new ForbiddenException('Administrator privileges are required');
  }

  async resolveDisputeRelease(actorId: string, disputeId: string, note: string) {
    await this.ensureAdmin(actorId);
    if (this.config.get<string>('PAYSTACK_PAYOUTS_ENABLED') !== 'true') throw new BadRequestException('Paystack payouts are disabled unless explicitly enabled in test mode');
    const dispute = await this.prisma.dispute.findUnique({ where: { id: disputeId }, include: { job: { include: { escrow: true } } } });
    const escrow = dispute?.job.escrow;
    if (!dispute || !escrow || dispute.status !== 'UNDER_REVIEW' || escrow.status !== EscrowStatus.DISPUTED) throw new BadRequestException('Dispute must be under review with unsettled disputed escrow');
    const account = await this.prisma.bankAccount.findUnique({ where: { userId: escrow.proId } });
    if (escrow.currency !== 'ZAR') throw new BadRequestException('Dispute payouts currently support ZAR only');
    if (!account || !account.accountTypeConfirmedAt || !account.paystackRecipientCode || !account.paystackAccountVerifiedAt) throw new BadRequestException('Professional must confirm and verify a Paystack payout account before dispute release');
    if (account.payoutHoldUntil && account.payoutHoldUntil > new Date()) throw new BadRequestException('Payout is temporarily held after bank-detail changes');
    const existingPayout = await this.prisma.payoutTransfer.findUnique({ where: { escrowId: escrow.id } });
    if (existingPayout && !['FAILED', 'BLOCKED_CONFIG'].includes(existingPayout.status)) throw new BadRequestException('An existing payout requires reconciliation before a dispute release can be submitted');
    if (!(await this.requireSecondApproval(actorId, dispute, escrow.amountCents, 'RELEASE'))) return { accepted: false, requiresSecondApproval: true, message: 'First approval recorded. A different administrator must approve this release.' };
    const nonce = `hauspro-dispute-release-${dispute.id}`;
    const payoutAmounts = this.payoutAmounts(escrow.amountCents);
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.escrowTransaction.updateMany({ where: { id: escrow.id, status: EscrowStatus.DISPUTED }, data: { status: EscrowStatus.PAYOUT_PENDING } });
      if (!changed.count) throw new BadRequestException('Escrow state changed; refresh and retry');
      const existingTransfer = await tx.payoutTransfer.findUnique({ where: { escrowId: escrow.id } });
      if (existingTransfer) {
        if (!['FAILED', 'BLOCKED_CONFIG'].includes(existingTransfer.status)) throw new BadRequestException('An existing payout requires reconciliation before a dispute release can be submitted');
        await tx.payoutTransfer.update({ where: { id: existingTransfer.id }, data: { resolutionDisputeId: dispute.id, approvedById: actorId, nonce: `${nonce}-${randomUUID()}`, providerReference: null, amountCents: payoutAmounts.amountCents, platformFeeCents: payoutAmounts.platformFeeCents, status: 'QUEUED', failureReason: null, attempts: 0, nextAttemptAt: new Date(), submittedAt: null, settledAt: null } });
      } else {
        await tx.payoutTransfer.create({ data: { escrowId: escrow.id, jobId: escrow.jobId, proId: escrow.proId, resolutionDisputeId: dispute.id, approvedById: actorId, nonce, amountCents: payoutAmounts.amountCents, platformFeeCents: payoutAmounts.platformFeeCents, currency: escrow.currency, status: 'QUEUED' } });
      }
      await tx.dispute.update({ where: { id: dispute.id }, data: { reviewNote: note.trim() } });
      await tx.auditEvent.create({ data: { userId: actorId, action: 'DISPUTE_RELEASE_APPROVED', resourceType: 'Dispute', resourceId: dispute.id, metadata: { escrowId: escrow.id, payoutNonce: nonce } } });
    });
    await this.processQueuedPayouts();
    return { accepted: true, message: 'Release was queued. The dispute remains open until the provider confirms payout settlement.' };
  }

  async resolveDisputeNoAction(actorId: string, disputeId: string, note: string) {
    await this.ensureAdmin(actorId);
    const dispute = await this.prisma.dispute.findUnique({ where: { id: disputeId }, include: { job: { include: { escrow: true } } } });
    const escrow = dispute?.job.escrow;
    if (!dispute || !escrow || dispute.status !== 'UNDER_REVIEW' || escrow.status !== EscrowStatus.DISPUTED) {
      throw new BadRequestException('Only an under-review dispute with unsettled escrow can be closed without action');
    }
    if (!dispute.priorEscrowStatus || !RESTORABLE_ESCROW_STATUSES.includes(dispute.priorEscrowStatus)) {
      throw new BadRequestException('Original escrow state is unavailable; finance review is required');
    }
    const existingPayout = await this.prisma.payoutTransfer.findUnique({ where: { escrowId: escrow.id } });
    if (existingPayout && !['FAILED', 'BLOCKED_CONFIG'].includes(existingPayout.status)) throw new BadRequestException('A payout already exists for this escrow; reconcile it before closing the dispute without action');
    if (!(await this.requireSecondApproval(actorId, dispute, escrow.amountCents, 'NO_ACTION'))) return { resolved: false, requiresSecondApproval: true, message: 'First approval recorded. A different administrator must approve closing this dispute without action.' };
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.escrowTransaction.updateMany({ where: { id: escrow.id, status: EscrowStatus.DISPUTED }, data: { status: dispute.priorEscrowStatus! } });
      if (!changed.count) throw new BadRequestException('Escrow state changed; refresh and retry');
      const restoredJobStatus = dispute.priorEscrowStatus === EscrowStatus.LOCKED ? JobStatus.IN_PROGRESS
        : dispute.priorEscrowStatus === EscrowStatus.PROOF_SUBMITTED ? JobStatus.AWAITING_CONFIRMATION : JobStatus.COMPLETED;
      await tx.job.update({ where: { id: escrow.jobId }, data: { status: restoredJobStatus } });
      await tx.dispute.update({ where: { id: dispute.id }, data: { status: 'RESOLVED_CLOSED', resolvedAt: new Date(), resolvedById: actorId, resolutionNote: note.trim(), reviewNote: note.trim() } });
      await tx.auditEvent.create({ data: { userId: actorId, action: 'DISPUTE_CLOSED_NO_ACTION', resourceType: 'Dispute', resourceId: dispute.id, metadata: { escrowId: escrow.id, restoredEscrowStatus: dispute.priorEscrowStatus, note: note.trim().slice(0, 500) } } });
    });
    return { resolved: true, status: 'RESOLVED_CLOSED', message: 'Dispute closed without release or refund; the original escrow state was restored.' };
  }

  async resolveDisputeRefund(actorId: string, disputeId: string, reason: string) {
    await this.ensureAdmin(actorId);
    const dispute = await this.prisma.dispute.findUnique({ where: { id: disputeId }, include: { job: { include: { escrow: { include: { paymentIntent: true } } } } } });
    const escrow = dispute?.job.escrow;
    const payment = escrow?.paymentIntent;
    if (!dispute || !escrow || !payment || dispute.status !== 'UNDER_REVIEW' || escrow.status !== EscrowStatus.DISPUTED) throw new BadRequestException('Dispute must be under review with unsettled disputed escrow');
    if (this.config.get<string>('PAYSTACK_MODE', 'mock') === 'mock' || payment.provider !== 'paystack' || !payment.providerReference || payment.status !== 'PAID') throw new BadRequestException('A provider-confirmed Paystack payment is required before refunding');
    const existingPayout = await this.prisma.payoutTransfer.findUnique({ where: { escrowId: escrow.id } });
    if (existingPayout && !['FAILED', 'BLOCKED_CONFIG'].includes(existingPayout.status)) throw new BadRequestException('A payout is not in a confirmed-failure state; reconcile it before issuing a refund');
    if (!(await this.requireSecondApproval(actorId, dispute, escrow.amountCents, 'REFUND'))) return { accepted: false, requiresSecondApproval: true, message: 'First approval recorded. A different administrator must approve this refund.' };
    let refund = await this.prisma.refundTransfer.findUnique({ where: { disputeId: dispute.id } });
    const nonce = `hauspro-refund-${dispute.id}-${randomUUID()}`;
    if (refund && refund.provider !== 'paystack') {
      throw new BadRequestException('This dispute has a legacy non-Paystack refund record; reconcile it manually before proceeding');
    }
    if (refund) {
      if (refund.status !== 'FAILED') throw new BadRequestException(`A refund request already exists (${refund.status}); reconcile it before attempting another refund`);
      refund = await this.prisma.refundTransfer.update({ where: { id: refund.id }, data: { nonce, provider: 'paystack', providerReference: null, status: 'SUBMITTING', failureReason: null, settledAt: null } });
    } else {
      refund = await this.prisma.refundTransfer.create({ data: { disputeId: dispute.id, escrowId: escrow.id, jobId: escrow.jobId, provider: 'paystack', nonce, amountCents: escrow.amountCents, currency: escrow.currency, status: 'SUBMITTING' } });
    }
    try {
      const result = await this.paystack.createRefund({
        transactionReference: payment.providerReference,
        amountCents: refund.amountCents,
        currency: refund.currency,
        nonce: refund.nonce,
        reason,
      });
      const normalizedStatus = result.status.toLowerCase();
      const persistedStatus = normalizedStatus === 'processed' ? 'SETTLED'
        : normalizedStatus === 'failed' ? 'FAILED'
        : normalizedStatus === 'needs-attention' ? 'NEEDS_REVIEW'
        : 'SUBMITTED';
      await this.prisma.refundTransfer.update({ where: { id: refund.id }, data: { providerReference: result.providerReference, status: persistedStatus, failureReason: normalizedStatus === 'needs-attention' ? 'Paystack requires additional refund attention' : null, ...(normalizedStatus === 'processed' ? { settledAt: new Date() } : {}) } });
      await this.prisma.auditEvent.create({ data: { userId: actorId, action: 'DISPUTE_REFUND_SUBMITTED', resourceType: 'Dispute', resourceId: dispute.id, metadata: { refundTransferId: refund.id, providerReference: result.providerReference, providerStatus: normalizedStatus, reason: reason.slice(0, 300) } } });
      if (normalizedStatus === 'processed') await this.settleRefund(refund.id, result.providerReference);
      return { accepted: true, status: normalizedStatus, message: normalizedStatus === 'processed' ? 'Paystack confirmed the refund as processed.' : 'Refund request submitted; the dispute closes only after Paystack confirms processing.' };
    } catch (error) {
      // A timeout can occur after Paystack accepts a refund. Keep it in review; never blindly resubmit.
      await this.prisma.refundTransfer.update({ where: { id: refund.id }, data: { status: 'NEEDS_REVIEW', failureReason: error instanceof Error ? error.message.slice(0, 400) : 'Provider response uncertain' } });
      throw error;
    }
  }

  @DistributedCron('*/5 * * * *', 'payments.reconcile-refunds')
  async reconcileSubmittedRefunds() {
    if (this.config.get<string>('PAYSTACK_MODE', 'mock') === 'mock') return;
    const stale = await this.prisma.refundTransfer.findMany({
      where: { status: { in: ['SUBMITTED', 'PAUSED', 'NEEDS_REVIEW'] }, updatedAt: { lt: new Date(Date.now() - 60_000) }, provider: 'paystack' },
      include: { escrow: { include: { paymentIntent: true } } },
      take: 25,
      orderBy: { updatedAt: 'asc' },
    });
    for (const refund of stale) {
      const transactionReference = refund.escrow.paymentIntent.providerReference;
      if (!transactionReference) continue;
      try {
        const providerRefunds = await this.paystack.listRefunds(transactionReference);
        const match = providerRefunds.find((candidate) =>
          (candidate.id !== undefined && String(candidate.id) === refund.providerReference) ||
          (candidate.refund_reference && candidate.refund_reference === refund.providerReference) ||
          (candidate.merchant_note || '').includes(refund.nonce),
        );
        if (!match) continue;
        await this.handleProviderRefund({
          providerReference: match.id !== undefined ? String(match.id) : match.refund_reference || undefined,
          transactionReference,
          nonce: refund.nonce,
          status: String(match.status || 'pending').toLowerCase(),
          reason: match.reason || undefined,
          amountCents: match.amount,
          currency: match.currency,
        });
      } catch {
        this.logger.warn(`paystack.refund_reconciliation_deferred refund=${refund.id}`);
      }
    }
  }

  async handleProviderRefund(event: { providerReference?: string; transactionReference?: string; nonce?: string; status: string; reason?: string; amountCents?: number; currency?: string }) {
    const providerReference = event.providerReference?.trim() || undefined;
    const directFilters: Prisma.RefundTransferWhereInput[] = [];
    if (providerReference) directFilters.push({ providerReference });
    if (event.nonce) directFilters.push({ nonce: event.nonce });
    let refund = directFilters.length ? await this.prisma.refundTransfer.findFirst({ where: { OR: directFilters } }) : null;

    // Paystack pending events can omit refund_reference. Match the latest active
    // refund for the original, provider-verified transaction in that case.
    if (!refund && event.transactionReference) {
      refund = await this.prisma.refundTransfer.findFirst({
        where: {
          provider: 'paystack',
          status: { in: ['SUBMITTING', 'SUBMITTED', 'PAUSED', 'NEEDS_REVIEW', 'FAILED'] },
          escrow: { is: { paymentIntent: { is: { providerReference: event.transactionReference } } } },
        },
        orderBy: { createdAt: 'desc' },
      });
    }
    if (!refund) return { received: true, ignored: true };

    const rawStatus = event.status.toLowerCase().replace(/^refund\./, '');
    const status = ({ refundcompleted: 'processed', refunderror: 'failed', refundpending: 'pending', refundsubmitted: 'pending', refundpaused: 'needs-attention' } as Record<string, string>)[rawStatus] || rawStatus;
    if (status === 'processed' && (event.amountCents !== refund.amountCents || String(event.currency || '').toUpperCase() !== refund.currency)) {
      await this.prisma.refundTransfer.update({ where: { id: refund.id }, data: { status: 'NEEDS_REVIEW', failureReason: 'Paystack refund webhook amount/currency missing or mismatched' } });
      await this.prisma.auditEvent.create({ data: { action: 'PAYSTACK_REFUND_WEBHOOK_MISMATCH', resourceType: 'RefundTransfer', resourceId: refund.id, metadata: {
        providerReference: providerReference || null, expectedAmountCents: refund.amountCents, actualAmountCents: event.amountCents ?? null,
        expectedCurrency: refund.currency, actualCurrency: event.currency ?? null,
      } } });
      return { received: true, needsReview: true };
    }
    if (refund.status === 'SETTLED' && status !== 'processed') return { received: true, ignored: true };
    if (refund.status === 'FAILED' && status === 'processed') {
      await this.prisma.$transaction(async (tx) => {
        await tx.refundTransfer.update({ where: { id: refund!.id }, data: { ...(providerReference ? { providerReference } : {}), status: 'NEEDS_REVIEW', failureReason: 'Paystack reported processing after a previously failed refund' } });
        await tx.auditEvent.create({ data: { action: 'CONTRADICTORY_REFUND_PROVIDER_STATUS', resourceType: 'RefundTransfer', resourceId: refund!.id, metadata: { providerReference: providerReference || null, transactionReference: event.transactionReference || null, nonce: event.nonce || null } } });
      });
      return { received: true, needsReview: true };
    }

    if (status === 'processed') {
      await this.prisma.refundTransfer.update({ where: { id: refund.id }, data: { ...(providerReference ? { providerReference } : {}), status: 'SETTLED', settledAt: new Date(), failureReason: null } });
      try {
        await this.settleRefund(refund.id, providerReference || refund.providerReference || 'paystack-confirmed');
      } catch (error) {
        await this.prisma.refundTransfer.update({ where: { id: refund.id }, data: { status: 'NEEDS_REVIEW', failureReason: error instanceof Error ? error.message.slice(0, 400) : 'Refund settlement requires finance review' } });
        await this.prisma.auditEvent.create({ data: { action: 'REFUND_SETTLEMENT_REQUIRES_REVIEW', resourceType: 'RefundTransfer', resourceId: refund.id, metadata: { providerReference: providerReference || null, reason: error instanceof Error ? error.message.slice(0, 300) : 'Unknown settlement error' } } });
        return { received: true, needsReview: true };
      }
    } else if (status === 'failed') {
      await this.prisma.refundTransfer.update({ where: { id: refund.id }, data: { ...(providerReference ? { providerReference } : {}), status: 'FAILED', failureReason: event.reason?.slice(0, 400) || 'Paystack refund failed', settledAt: null } });
    } else if (status === 'needs-attention') {
      await this.prisma.refundTransfer.update({ where: { id: refund.id }, data: { ...(providerReference ? { providerReference } : {}), status: 'NEEDS_REVIEW', failureReason: event.reason?.slice(0, 400) || 'Paystack requires additional refund information' } });
    } else if (['pending', 'processing'].includes(status)) {
      await this.prisma.refundTransfer.update({ where: { id: refund.id }, data: { ...(providerReference ? { providerReference } : {}), status: 'SUBMITTED', failureReason: null } });
    } else {
      return { received: true, ignored: true };
    }
    return { received: true, processed: true };
  }

  private async settleRefund(refundId: string, providerReference: string) {
    await this.prisma.$transaction(async (tx) => {
      const refund = await tx.refundTransfer.findUnique({ where: { id: refundId } });
      if (!refund) throw new BadRequestException('Refund transfer not found');
      const escrow = await tx.escrowTransaction.findUnique({ where: { id: refund.escrowId } });
      const dispute = await tx.dispute.findUnique({ where: { id: refund.disputeId } });
      if (!escrow || !dispute) throw new BadRequestException('Refund escrow/dispute is missing');
      if (escrow.status === EscrowStatus.REFUNDED && dispute.status === 'RESOLVED_REFUND') return;
      if (escrow.status !== EscrowStatus.DISPUTED || dispute.status !== 'UNDER_REVIEW') throw new BadRequestException('Refund settled after dispute state changed; finance review required');
      const escrowClaim = await tx.escrowTransaction.updateMany({
        where: { id: escrow.id, status: EscrowStatus.DISPUTED },
        data: { status: EscrowStatus.REFUNDED },
      });
      if (escrowClaim.count !== 1) {
        const latest = await tx.escrowTransaction.findUnique({ where: { id: escrow.id }, select: { status: true } });
        if (latest?.status === EscrowStatus.REFUNDED) return;
        throw new BadRequestException('Escrow state changed during refund settlement; finance review required');
      }
      const paymentClaim = await tx.paymentIntent.updateMany({
        where: { id: escrow.paymentIntentId, status: 'PAID' },
        data: { status: 'REFUNDED' },
      });
      if (paymentClaim.count !== 1) throw new BadRequestException('Payment state changed during refund settlement; finance review required');
      const disputeClaim = await tx.dispute.updateMany({
        where: { id: dispute.id, status: 'UNDER_REVIEW' },
        data: { status: 'RESOLVED_REFUND', resolvedAt: new Date(), resolutionNote: 'Refund confirmed by payment provider' },
      });
      if (disputeClaim.count !== 1) throw new BadRequestException('Dispute state changed during refund settlement; finance review required');
      await tx.payoutTransfer.updateMany({ where: { escrowId: escrow.id, status: { in: ['FAILED', 'BLOCKED_CONFIG'] } }, data: { status: 'SUPERSEDED', failureReason: 'Superseded by provider-confirmed refund' } });
      await tx.job.update({ where: { id: escrow.jobId }, data: { status: JobStatus.CANCELLED } });
      await tx.ledgerEntry.createMany({ data: [
        { idempotencyKey: `refund:${refund.id}:liability`, journalId: `refund:${refund.id}:settlement`, type: 'REFUND_SETTLED', accountCode: 'ESCROW_LIABILITY', direction: 'DEBIT', jobId: refund.jobId, escrowId: escrow.id, paymentIntentId: escrow.paymentIntentId, amountCents: refund.amountCents, currency: refund.currency, providerReference },
        { idempotencyKey: `refund:${refund.id}:clearing`, journalId: `refund:${refund.id}:settlement`, type: 'REFUND_SETTLED', accountCode: 'PROVIDER_CLEARING', direction: 'CREDIT', jobId: refund.jobId, escrowId: escrow.id, paymentIntentId: escrow.paymentIntentId, amountCents: refund.amountCents, currency: refund.currency, providerReference },
      ], skipDuplicates: true });
      await tx.auditEvent.create({ data: { action: 'ESCROW_REFUND_SETTLED', resourceType: 'EscrowTransaction', resourceId: escrow.id, metadata: { refundTransferId: refund.id, providerReference } } });
      const job = await tx.job.findUniqueOrThrow({ where: { id: escrow.jobId }, select: { clientId: true, title: true } });
      await this.delivery.enqueueNotification(tx, job.clientId, 'REFUND_SETTLED', 'Your refund has settled', `The refund for ${job.title} was confirmed by the payment provider.`, { jobId: escrow.jobId, escrowId: escrow.id, refundTransferId: refund.id });
    });
  }

  private async settle(transferId: string, providerReference: string) {
    await this.prisma.$transaction(async (tx) => {
      const transfer = await tx.payoutTransfer.findUnique({ where: { id: transferId } });
      if (!transfer) throw new BadRequestException('Payout transfer not found');
      const escrow = await tx.escrowTransaction.findUnique({ where: { id: transfer.escrowId } });
      if (!escrow) throw new BadRequestException('Escrow not found for payout');
      if (escrow.status === EscrowStatus.RELEASED) return;
      if (escrow.status !== EscrowStatus.PAYOUT_PENDING) throw new BadRequestException(`Cannot settle payout while escrow is ${escrow.status}`);
      const activeDispute = await tx.dispute.findFirst({ where: { jobId: escrow.jobId, status: { in: ['OPEN', 'UNDER_REVIEW'] } } });
      const authorizedResolution = activeDispute && transfer.resolutionDisputeId === activeDispute.id && activeDispute.status === 'UNDER_REVIEW';
      if (activeDispute && !authorizedResolution) {
        // The provider already paid; record the settlement but flag the inconsistency for finance review.
        await tx.payoutTransfer.update({ where: { id: transfer.id }, data: { status: 'SETTLED_REVIEW', failureReason: 'Provider settlement arrived while dispute was active' } });
        await tx.auditEvent.create({ data: { action: 'PAYOUT_SETTLED_WITH_ACTIVE_DISPUTE', resourceType: 'PayoutTransfer', resourceId: transfer.id, metadata: { disputeId: activeDispute.id, providerReference } } });
        return;
      }
      const escrowClaim = await tx.escrowTransaction.updateMany({
        where: { id: escrow.id, status: EscrowStatus.PAYOUT_PENDING },
        data: { status: EscrowStatus.RELEASED, releasedAt: new Date(), releasedBy: transfer.approvedById || null },
      });
      if (escrowClaim.count !== 1) {
        const latest = await tx.escrowTransaction.findUnique({ where: { id: escrow.id }, select: { status: true } });
        if (latest?.status === EscrowStatus.RELEASED) return;
        throw new BadRequestException('Escrow state changed during payout settlement; finance review required');
      }
      if (authorizedResolution && activeDispute) {
        const disputeClaim = await tx.dispute.updateMany({
          where: { id: activeDispute.id, status: 'UNDER_REVIEW' },
          data: { status: 'RESOLVED_RELEASE', resolvedAt: new Date(), resolutionNote: activeDispute.reviewNote || 'Released after provider-confirmed payout', resolvedById: transfer.approvedById || undefined },
        });
        if (disputeClaim.count !== 1) throw new BadRequestException('Dispute state changed during payout settlement; finance review required');
      }
      await tx.chat.deleteMany({ where: { jobId: escrow.jobId } });
      await tx.job.update({ where: { id: escrow.jobId }, data: { status: JobStatus.COMPLETED } });
      await tx.ledgerEntry.createMany({ data: [
        { idempotencyKey: `payout:${transfer.id}:liability`, journalId: `payout:${transfer.id}:settlement`, type: 'PAYOUT_SETTLED', accountCode: 'ESCROW_LIABILITY', direction: 'DEBIT', jobId: transfer.jobId, escrowId: escrow.id, amountCents: escrow.amountCents, currency: transfer.currency, providerReference },
        { idempotencyKey: `payout:${transfer.id}:clearing`, journalId: `payout:${transfer.id}:settlement`, type: 'PAYOUT_SETTLED', accountCode: 'PROVIDER_CLEARING', direction: 'CREDIT', jobId: transfer.jobId, escrowId: escrow.id, amountCents: transfer.amountCents, currency: transfer.currency, providerReference },
        ...(transfer.platformFeeCents > 0 ? [{ idempotencyKey: `payout:${transfer.id}:platform-fee`, journalId: `payout:${transfer.id}:settlement`, type: 'PLATFORM_FEE' as const, accountCode: 'PLATFORM_REVENUE', direction: 'CREDIT' as const, jobId: transfer.jobId, escrowId: escrow.id, amountCents: transfer.platformFeeCents, currency: transfer.currency, providerReference }] : []),
      ], skipDuplicates: true });
      await tx.auditEvent.create({ data: { userId: transfer.proId, action: 'ESCROW_PAYOUT_SETTLED', resourceType: 'EscrowTransaction', resourceId: escrow.id, metadata: { payoutTransferId: transfer.id, providerReference, amountCents: transfer.amountCents, currency: transfer.currency } } });
      await this.delivery.enqueueNotification(tx, transfer.proId, 'PAYOUT_SETTLED', 'Your payout has settled', `A payout of ${(transfer.amountCents / 100).toFixed(2)} ${transfer.currency} was confirmed by the payment provider.`, { jobId: transfer.jobId, escrowId: escrow.id, payoutTransferId: transfer.id });
    });
  }
}
