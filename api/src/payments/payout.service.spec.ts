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
