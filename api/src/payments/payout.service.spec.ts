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

  it('does not requeue ambiguous submissions while payout support is disabled', async () => {
    const prisma = { payoutTransfer: { updateMany: jest.fn(), findMany: jest.fn() }, $queryRaw: jest.fn().mockResolvedValue([{ ownerToken: 'test-owner' }]), $executeRaw: jest.fn().mockResolvedValue(1) } as any;
    const config = { get: (key: string, fallback?: string) => key === 'PAYSTACK_PAYOUTS_ENABLED' ? 'false' : fallback } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, config, {} as any, {} as any);
    await service.processQueuedPayouts();
    expect(prisma.payoutTransfer.updateMany).not.toHaveBeenCalled();
    expect(prisma.payoutTransfer.findMany).not.toHaveBeenCalled();
  });

});
