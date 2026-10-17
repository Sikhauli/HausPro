import { PayoutService } from './payout.service';

describe('PayoutService release guard', () => {
  it('does not query or release escrow while Stitch payouts are disabled', async () => {
    const prisma = { escrowTransaction: { findMany: jest.fn() } } as any;
    const config = { get: (key: string, fallback?: string) => key === 'STITCH_MODE' ? 'mock' : key === 'STITCH_PAYOUTS_ENABLED' ? 'false' : fallback } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, config, {} as any);
    await service.scheduleEligiblePayouts();
    expect(prisma.escrowTransaction.findMany).not.toHaveBeenCalled();
  });
});


describe('PayoutService ambiguous provider submission recovery', () => {
  const config = { get: (key: string, fallback?: string) =>
    key === 'STITCH_MODE' ? 'real' :
    key === 'STITCH_PAYOUTS_ENABLED' ? 'true' : fallback,
  } as any;

  it('does not automatically requeue a stale SUBMITTING transfer', async () => {
    const updateMany = jest.fn();
    const prisma = {
      payoutTransfer: { updateMany, findMany: jest.fn().mockResolvedValue([]) },
    } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, config, {} as any);

    await service.processQueuedPayouts();

    expect(updateMany).not.toHaveBeenCalled();
    expect(prisma.payoutTransfer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ status: 'QUEUED' }) }),
    );
  });

  it('quarantines an unresolved stale submission instead of retrying a possible payout', async () => {
    const transfer = {
      id: 'transfer-1',
      nonce: 'hauspro-stable-nonce',
      status: 'SUBMITTING',
    };
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const prisma = {
      payoutTransfer: {
        findMany: jest.fn().mockResolvedValue([transfer]),
        updateMany,
      },
    } as any;
    const stitch = { getDisbursementByNonce: jest.fn().mockResolvedValue(null) } as any;
    const service = new PayoutService(prisma, {} as any, stitch, config, {} as any);

    await service.reconcileSubmittedPayouts();

    expect(stitch.getDisbursementByNonce).toHaveBeenCalledWith(transfer.nonce);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: transfer.id, status: 'SUBMITTING' }),
      data: expect.objectContaining({
        status: 'NEEDS_REVIEW',
        failureReason: expect.stringContaining('Do not resubmit'),
      }),
    }));
  });
});


describe('PayoutService ambiguous refund submission recovery', () => {
  it('quarantines a stale refund submission when provider lookup is inconclusive', async () => {
    const refund = { id: 'refund-1', nonce: 'hauspro-refund-stable-nonce', status: 'SUBMITTING' };
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const prisma = { refundTransfer: { findMany: jest.fn().mockResolvedValue([refund]), updateMany } } as any;
    const stitch = { getRefundByNonce: jest.fn().mockResolvedValue(null) } as any;
    const config = { get: (key: string, fallback?: string) =>
      key === 'STITCH_MODE' ? 'real' : fallback,
    } as any;
    const service = new PayoutService(prisma, {} as any, stitch, config, {} as any);

    await service.reconcileSubmittedRefunds();

    expect(stitch.getRefundByNonce).toHaveBeenCalledWith(refund.nonce);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: refund.id, status: 'SUBMITTING' }),
      data: expect.objectContaining({
        status: 'NEEDS_REVIEW',
        failureReason: expect.stringContaining('Do not resubmit'),
      }),
    }));
  });
});
