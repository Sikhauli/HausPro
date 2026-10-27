import { PayoutService } from './payout.service';

describe('PayoutService release guard', () => {
  it('never submits transfers while Paystack payout support is disabled, even with legacy Stitch flags set', async () => {
    const prisma = {
      escrowTransaction: { findMany: jest.fn() },
      payoutTransfer: { updateMany: jest.fn() },
    } as any;
    const config = {
      get: (key: string, fallback?: string) => {
        if (key === 'PAYSTACK_PAYOUTS_ENABLED') return 'false';
        if (key === 'STITCH_MODE') return 'real';
        if (key === 'STITCH_PAYOUTS_ENABLED') return 'true';
        return fallback;
      },
    } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, config, {} as any);
    await service.scheduleEligiblePayouts();
    expect(prisma.escrowTransaction.findMany).not.toHaveBeenCalled();
  });
});
