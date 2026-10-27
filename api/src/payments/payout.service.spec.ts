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

  it('does not requeue ambiguous submissions while payout support is disabled', async () => {
    const prisma = { payoutTransfer: { updateMany: jest.fn(), findMany: jest.fn() }, $queryRaw: jest.fn().mockResolvedValue([{ ownerToken: 'test-owner' }]), $executeRaw: jest.fn().mockResolvedValue(1) } as any;
    const config = { get: (key: string, fallback?: string) => key === 'PAYSTACK_PAYOUTS_ENABLED' ? 'false' : fallback } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, config, {} as any, {} as any);
    await service.processQueuedPayouts();
    expect(prisma.payoutTransfer.updateMany).not.toHaveBeenCalled();
    expect(prisma.payoutTransfer.findMany).not.toHaveBeenCalled();
  });

});
