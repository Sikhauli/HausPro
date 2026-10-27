import { ForbiddenException } from '@nestjs/common';
import { AdminService } from './admin.service';

describe('AdminService analytics', () => {
  const prisma: any = {
    user: {
      findUnique: jest.fn(),
      groupBy: jest.fn(),
    },
    job: { groupBy: jest.fn() },
    paymentIntent: { groupBy: jest.fn() },
    escrowTransaction: { groupBy: jest.fn() },
    dispute: { groupBy: jest.fn(), count: jest.fn() },
    verification: { count: jest.fn() },
    $queryRaw: jest.fn(),
  };
  let service: AdminService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AdminService(prisma, {} as any);
    prisma.user.findUnique.mockResolvedValue({ role: 'ADMIN' });
    prisma.$queryRaw.mockResolvedValue([
      { day: new Date('2026-10-01T00:00:00.000Z'), users: 3n, jobs: 2n, paidPayments: 1n },
    ]);
    prisma.user.groupBy.mockResolvedValue([{ role: 'CLIENT', _count: { _all: 3 } }]);
    prisma.job.groupBy.mockResolvedValue([{ status: 'OPEN', _count: { _all: 2 } }]);
    prisma.paymentIntent.groupBy
      .mockResolvedValueOnce([{ status: 'PAID', _count: { _all: 1 }, _sum: { amountCents: 10000 } }])
      .mockResolvedValueOnce([{ currency: 'ZAR', _count: { _all: 1 }, _sum: { amountCents: 10000 } }]);
    prisma.escrowTransaction.groupBy.mockResolvedValue([{ status: 'LOCKED', _count: { _all: 1 }, _sum: { amountCents: 10000 } }]);
    prisma.dispute.groupBy.mockResolvedValue([{ status: 'OPEN', _count: { _all: 1 } }]);
    prisma.dispute.count.mockResolvedValue(1);
    prisma.verification.count.mockResolvedValue(2);
  });

  it('returns aggregate metrics and clamps the requested period', async () => {
    const result = await service.analytics('admin-id', 500);

    expect(result.periodDays).toBe(90);
    expect(result.summary).toEqual({
      totalUsers: 3,
      totalJobs: 2,
      paidPayments: 1,
      pendingVerifications: 2,
      openDisputes: 1,
    });
    expect(result.trends).toEqual([{
      date: '2026-10-01',
      newUsers: 3,
      newJobs: 2,
      paidPayments: 1,
    }]);
    expect(result.paidVolumeByCurrency).toEqual([{ currency: 'ZAR', count: 1, amountCents: 10000 }]);
  });

  it('rejects non-admin access before querying analytics', async () => {
    prisma.user.findUnique.mockResolvedValue({ role: 'CLIENT' });
    await expect(service.analytics('client-id', 30)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});
