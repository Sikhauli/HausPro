import { PayoutService } from './payout.service';

describe('PayoutService release guard', () => {
  it('never submits transfers while Paystack payout support is disabled, even with legacy Stitch flags set', async () => {
    const prisma = {
      escrowTransaction: { findMany: jest.fn() },
      payoutTransfer: { updateMany: jest.fn() },
      $queryRaw: jest.fn().mockResolvedValue([{ ownerToken: 'test-owner' }]),
      $executeRaw: jest.fn().mockResolvedValue(1),
    } as any;
    const config = {
      get: (key: string, fallback?: string) => {
        if (key === 'PAYSTACK_PAYOUTS_ENABLED') return 'false';
        if (key === 'STITCH_MODE') return 'real';
        if (key === 'STITCH_PAYOUTS_ENABLED') return 'true';
        return fallback;
      },
    } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, config, {} as any, {} as any);
    await service.scheduleEligiblePayouts();
    expect(prisma.escrowTransaction.findMany).not.toHaveBeenCalled();
  });

  it('submits an eligible sandbox payout through Paystack with a stable reference', async () => {
    const transfer = { id: 'payout-1', escrowId: 'escrow-1', nonce: 'hauspro-payout-nonce', amountCents: 11250, currency: 'ZAR', jobId: 'job-1', attempts: 0, resolutionDisputeId: null };
    const prisma = {
      payoutTransfer: { findMany: jest.fn().mockResolvedValue([transfer]), updateMany: jest.fn().mockResolvedValue({ count: 1 }), update: jest.fn() },
      escrowTransaction: { findUnique: jest.fn().mockResolvedValue({
        id: 'escrow-1', jobId: 'job-1', proId: 'pro-1', status: 'PAYOUT_PENDING',
        pro: { bankAccount: { accountTypeConfirmedAt: new Date(), paystackRecipientCode: 'RCP_test123', paystackAccountVerifiedAt: new Date(), payoutHoldUntil: null } },
        job: { disputes: [] },
      }), updateMany: jest.fn() },
      auditEvent: { create: jest.fn() }, $queryRaw: jest.fn().mockResolvedValue([{ ownerToken: 'test-owner' }]), $executeRaw: jest.fn().mockResolvedValue(1),
    } as any;
    const config = { get: (key: string, fallback?: string) => key === 'PAYSTACK_PAYOUTS_ENABLED' ? 'true' : fallback } as any;
    const paystack = {
      transferReferenceForNonce: jest.fn().mockReturnValue('hp_0123456789abcdef0123456789abcdef'),
      initiateTransfer: jest.fn().mockResolvedValue({ providerReference: 'hp_0123456789abcdef0123456789abcdef', status: 'pending' }),
      verifyTransfer: jest.fn(),
    } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, config, {} as any, paystack);
    const handle = jest.spyOn(service, 'handleProviderDisbursement').mockResolvedValue({ received: true, processed: true } as any);
    await service.processQueuedPayouts();
    expect(paystack.initiateTransfer).toHaveBeenCalledWith(expect.objectContaining({ nonce: transfer.nonce, amountCents: 11250, currency: 'ZAR', recipientCode: 'RCP_test123' }));
    expect(prisma.payoutTransfer.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'payout-1', status: 'QUEUED' },
      data: expect.objectContaining({ status: 'SUBMITTING', providerReference: 'hp_0123456789abcdef0123456789abcdef' }),
    }));
    expect(handle).toHaveBeenCalledWith(expect.objectContaining({ providerReference: 'hp_0123456789abcdef0123456789abcdef', status: 'DisbursementPending' }));
  });

  it('recovers a worker crash before provider submission using the same reference', async () => {
    const transfer = { id: 'payout-crashed', nonce: 'hauspro-payout-crash', providerReference: 'hp_0123456789abcdef0123456789abcdef', status: 'SUBMITTING', amountCents: 9000, currency: 'ZAR', attempts: 1, updatedAt: new Date(Date.now() - 120_000) };
    const prisma = { payoutTransfer: { findMany: jest.fn().mockResolvedValue([transfer]), updateMany: jest.fn().mockResolvedValue({ count: 1 }), update: jest.fn() }, $queryRaw: jest.fn().mockResolvedValue([{ ownerToken: 'test-owner' }]), $executeRaw: jest.fn().mockResolvedValue(1) } as any;
    const config = { get: (key: string, fallback?: string) => key === 'PAYSTACK_PAYOUTS_ENABLED' ? 'true' : fallback } as any;
    const paystack = { verifyTransfer: jest.fn().mockResolvedValue(null), transferReferenceForNonce: jest.fn().mockReturnValue(transfer.providerReference) } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, config, {} as any, paystack);
    await service.reconcileSubmittedPayouts();
    expect(paystack.verifyTransfer).toHaveBeenCalledWith(transfer.providerReference);
    expect(prisma.payoutTransfer.updateMany).toHaveBeenCalledWith({ where: { id: transfer.id, status: 'SUBMITTING', providerReference: transfer.providerReference }, data: expect.objectContaining({ status: 'QUEUED', nextAttemptAt: expect.any(Date) }) });
  });

  it('holds a Paystack payout webhook for finance review when amount/currency does not match', async () => {
    const prisma = { payoutTransfer: { findFirst: jest.fn().mockResolvedValue({ id: 'payout-1', amountCents: 12500, currency: 'ZAR', status: 'SUBMITTED' }), update: jest.fn() }, auditEvent: { create: jest.fn() } } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, {} as any, {} as any, {} as any);
    const result = await service.handleProviderDisbursement({ provider: 'paystack', providerReference: 'hp_123', status: 'DisbursementCompleted', amountCents: 10000, currency: 'ZAR' });
    expect(result).toEqual({ received: true, needsReview: true });
    expect(prisma.payoutTransfer.update).toHaveBeenCalledWith({ where: { id: 'payout-1' }, data: { status: 'SETTLED_REVIEW', failureReason: 'Paystack payout webhook amount/currency missing or mismatched' } });
    expect(prisma.auditEvent.create).toHaveBeenCalled();
  });

  it('holds a processed refund webhook for finance review when amount/currency does not match', async () => {
    const prisma = { refundTransfer: { findFirst: jest.fn().mockResolvedValue({ id: 'refund-1', amountCents: 12500, currency: 'ZAR', status: 'SUBMITTED' }), update: jest.fn() }, auditEvent: { create: jest.fn() } } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, {} as any, {} as any, {} as any);
    const result = await service.handleProviderRefund({ providerReference: 'refund-ref-1', status: 'processed', amountCents: 10000, currency: 'ZAR' });
    expect(result).toEqual({ received: true, needsReview: true });
    expect(prisma.refundTransfer.update).toHaveBeenCalledWith({ where: { id: 'refund-1' }, data: { status: 'NEEDS_REVIEW', failureReason: 'Paystack refund webhook amount/currency missing or mismatched' } });
    expect(prisma.auditEvent.create).toHaveBeenCalled();
  });

  it('does not requeue ambiguous submissions while payout support is disabled', async () => {
    const prisma = { payoutTransfer: { updateMany: jest.fn(), findMany: jest.fn() }, $queryRaw: jest.fn().mockResolvedValue([{ ownerToken: 'test-owner' }]), $executeRaw: jest.fn().mockResolvedValue(1) } as any;
    const config = { get: (key: string, fallback?: string) => key === 'PAYSTACK_PAYOUTS_ENABLED' ? 'false' : fallback } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, config, {} as any, {} as any);
    await service.processQueuedPayouts();
    expect(prisma.payoutTransfer.updateMany).not.toHaveBeenCalled();
    expect(prisma.payoutTransfer.findMany).not.toHaveBeenCalled();
  });


  it('reconciles ledger aggregates in PostgreSQL and caps journal details', async () => {
    const prisma = {
      $queryRaw: jest.fn()
        .mockResolvedValueOnce([{ ownerToken: 'test-owner' }])
        .mockResolvedValueOnce([{ currency: 'ZAR', debits: 30000n, credits: 30000n }])
        .mockResolvedValueOnce([{ journalId: 'bad-journal', currency: 'ZAR', debits: 12000n, credits: 11000n }]),
      $executeRaw: jest.fn().mockResolvedValue(1),
      ledgerReconciliationSnapshot: { upsert: jest.fn().mockResolvedValue({}) },
    } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, { get: (_key: string, fallback?: string) => fallback } as any, {} as any, {} as any);

    await service.refreshLedgerReconciliationSnapshot();

    expect(prisma.ledgerReconciliationSnapshot.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'global' },
      create: expect.objectContaining({
        byCurrency: { ZAR: { debits: 30000, credits: 30000, balanced: true } },
        unbalancedJournals: [{ journalId: 'bad-journal', currency: 'ZAR', debits: 12000, credits: 11000, differenceCents: 1000 }],
      }),
    }));
    const aggregationSql = prisma.$queryRaw.mock.calls.slice(1).map((call: unknown[]) => String(call[0]?.toString?.() || call[0]));
    expect(aggregationSql.some((query: string) => query.includes('GROUP BY "journalId", "currency"') && query.includes('LIMIT 100'))).toBe(true);
  });


  it('treats a concurrent refund settlement as idempotent after the escrow compare-and-set loses', async () => {
    const tx = {
      refundTransfer: { findUnique: jest.fn().mockResolvedValue({ id: 'refund-1', escrowId: 'escrow-1', disputeId: 'dispute-1', jobId: 'job-1', amountCents: 5000, currency: 'ZAR' }) },
      escrowTransaction: {
        findUnique: jest.fn()
          .mockResolvedValueOnce({ id: 'escrow-1', status: 'DISPUTED', paymentIntentId: 'payment-1' })
          .mockResolvedValueOnce({ status: 'REFUNDED' }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      dispute: { findUnique: jest.fn().mockResolvedValue({ id: 'dispute-1', status: 'UNDER_REVIEW' }) },
      paymentIntent: { updateMany: jest.fn() },
      payoutTransfer: { updateMany: jest.fn() },
      job: { update: jest.fn() },
      ledgerEntry: { createMany: jest.fn() },
      auditEvent: { create: jest.fn() },
    } as any;
    const prisma = { $transaction: jest.fn((callback: (client: any) => unknown) => callback(tx)) } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, {} as any, {} as any, {} as any);

    await expect((service as any).settleRefund('refund-1', 'paystack-refund-1')).resolves.toBeUndefined();

    expect(tx.escrowTransaction.updateMany).toHaveBeenCalledWith({
      where: { id: 'escrow-1', status: 'DISPUTED' },
      data: { status: 'REFUNDED' },
    });
    expect(tx.paymentIntent.updateMany).not.toHaveBeenCalled();
    expect(tx.ledgerEntry.createMany).not.toHaveBeenCalled();
  });

  it('does not duplicate ledger postings when concurrent payout settlement loses the escrow claim', async () => {
    const tx = {
      payoutTransfer: { findUnique: jest.fn().mockResolvedValue({
        id: 'payout-1', escrowId: 'escrow-1', proId: 'pro-1', jobId: 'job-1',
        amountCents: 9000, currency: 'ZAR', platformFeeCents: 1000, approvedById: 'admin-1',
      }) },
      escrowTransaction: {
        findUnique: jest.fn()
          .mockResolvedValueOnce({ id: 'escrow-1', jobId: 'job-1', status: 'PAYOUT_PENDING' })
          .mockResolvedValueOnce({ status: 'RELEASED' }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      dispute: { findFirst: jest.fn().mockResolvedValue(null) },
      ledgerEntry: { createMany: jest.fn() },
      auditEvent: { create: jest.fn() },
      chat: { deleteMany: jest.fn() },
      job: { update: jest.fn() },
    } as any;
    const prisma = { $transaction: jest.fn((callback: (client: any) => unknown) => callback(tx)) } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, {} as any, {} as any, {} as any);

    await expect((service as any).settle('payout-1', 'paystack-ref-1')).resolves.toBeUndefined();

    expect(tx.escrowTransaction.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'escrow-1', status: 'PAYOUT_PENDING' },
    }));
    expect(tx.ledgerEntry.createMany).not.toHaveBeenCalled();
    expect(tx.auditEvent.create).not.toHaveBeenCalled();
    expect(tx.job.update).not.toHaveBeenCalled();
  });

});
