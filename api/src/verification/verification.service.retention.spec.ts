import { VerificationService } from './verification.service';
import { VerificationStatus } from '@prisma/client';

describe('VerificationService identity retention', () => {
  const candidate = {
    id: 'verification-1',
    userId: 'user-1',
    status: VerificationStatus.VERIFIED,
    reviewedAt: new Date(Date.now() - 400 * 24 * 60 * 60_000),
    idAssetUrl: '/uploads/id-front.jpg',
    selfieAssetUrl: '/uploads/selfie.jpg',
    assets: [
      { id: 'asset-1', url: '/uploads/id-front.jpg' },
      { id: 'asset-2', url: '/uploads/id-back.jpg' },
    ],
  };

  it('deletes duplicate managed objects once, clears references and audits the purge', async () => {
    const tx = {
      verificationAsset: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
      verification: { update: jest.fn().mockResolvedValue({}) },
      auditEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      verification: { findMany: jest.fn().mockResolvedValue([candidate]) },
      $queryRaw: jest.fn().mockResolvedValue([{ ownerToken: 'test-owner' }]),
      $executeRaw: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn((callback: (value: typeof tx) => unknown) => callback(tx)),
    } as any;
    const uploads = { deleteManagedUpload: jest.fn().mockResolvedValue(undefined) } as any;
    const config = { get: (_key: string, fallback?: unknown) => fallback } as any;
    const service = new VerificationService(prisma, uploads, {} as any, config);

    await expect(service.purgeExpiredVerificationAssets()).resolves.toEqual({ examined: 1 });
    expect(uploads.deleteManagedUpload.mock.calls.map((call: string[]) => call[0])).toEqual([
      '/uploads/id-front.jpg',
      '/uploads/selfie.jpg',
      '/uploads/id-back.jpg',
    ]);
    expect(tx.verificationAsset.deleteMany).toHaveBeenCalledWith({ where: { verificationId: 'verification-1' } });
    expect(tx.verification.update).toHaveBeenCalledWith({
      where: { id: 'verification-1' },
      data: { idAssetUrl: null, selfieAssetUrl: null },
    });
    expect(tx.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'VERIFICATION_ASSETS_PURGED_BY_RETENTION_POLICY' }),
    }));
  });

  it('retains database references if any object deletion fails so the next run can retry', async () => {
    const tx = {
      verificationAsset: { deleteMany: jest.fn() },
      verification: { update: jest.fn() },
      auditEvent: { create: jest.fn() },
    };
    const prisma = {
      verification: { findMany: jest.fn().mockResolvedValue([candidate]) },
      $queryRaw: jest.fn().mockResolvedValue([{ ownerToken: 'test-owner' }]),
      $executeRaw: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn((callback: (value: typeof tx) => unknown) => callback(tx)),
    } as any;
    const uploads = {
      deleteManagedUpload: jest.fn()
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('storage unavailable'))
        .mockResolvedValue(undefined),
    } as any;
    const service = new VerificationService(prisma, uploads, {} as any, { get: (_key: string, fallback?: unknown) => fallback } as any);

    await expect(service.purgeExpiredVerificationAssets()).resolves.toEqual({ examined: 1 });
    expect(tx.verificationAsset.deleteMany).not.toHaveBeenCalled();
    expect(tx.verification.update).not.toHaveBeenCalled();
    expect(tx.auditEvent.create).not.toHaveBeenCalled();
  });
});
