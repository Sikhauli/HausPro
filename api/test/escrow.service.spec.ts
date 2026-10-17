import { BadRequestException } from '@nestjs/common';
import { EscrowStatus, JobStatus } from '@prisma/client';
import { EscrowService } from '../src/escrow/escrow.service';
import { DeliveryService } from '../src/delivery/delivery.service';

describe('EscrowService proof and confirmation safety', () => {

  const deliveryStub = {
    generateOtp: jest.fn().mockReturnValue('123456'),
    sendEmail: jest.fn().mockResolvedValue({ delivered: true }),
    enqueueNotification: jest.fn().mockResolvedValue(undefined),
  } as unknown as DeliveryService;
  
  it('rejects device-local file URIs instead of persisting unusable evidence', async () => {
    const prisma = { escrowTransaction: { findUnique: jest.fn() } } as any;
    const service = new EscrowService(prisma, { signedUrl: (url: string) => url } as any, deliveryStub);
    await expect(service.proof('pro-1', {
      jobId: '00000000-0000-4000-8000-000000000001',
      photo_urls: ['file:///private/photo-a.jpg', 'file:///private/photo-b.jpg'],
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.escrowTransaction.findUnique).not.toHaveBeenCalled();
  });

  it('records client confirmation without falsely marking escrow as paid out', async () => {
    const escrow = {
      id: 'escrow-1',
      jobId: 'job-1',
      proId: 'pro-1',
      status: EscrowStatus.PROOF_SUBMITTED,
      job: { clientId: 'client-1' },
    };
    const tx = {
      escrowTransaction: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ ...escrow, status: EscrowStatus.CONFIRMED, proofs: [] }),
      },
      job: { update: jest.fn().mockResolvedValue({ id: 'job-1', status: JobStatus.COMPLETED }) },
      chat: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      auditEvent: { create: jest.fn().mockResolvedValue({ id: 'audit-1' }) },
    };
    const prisma = {
      escrowTransaction: { findUnique: jest.fn().mockResolvedValue(escrow) },
      $transaction: jest.fn((callback: (client: any) => unknown) => callback(tx)),
    } as any;
    const service = new EscrowService(prisma, { signedUrl: (url: string) => url } as any, deliveryStub);

    const result = await service.confirm('client-1', { p_escrow_id: 'escrow-1' });

    expect(tx.escrowTransaction.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: EscrowStatus.CONFIRMED }),
    }));
    expect(result.status).toBe(EscrowStatus.CONFIRMED);
    expect(tx.job.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { status: JobStatus.COMPLETED },
    }));
  });
});


describe('EscrowService concurrent confirmation', () => {
  const deliveryStub = {
    generateOtp: jest.fn().mockReturnValue('123456'),
    sendEmail: jest.fn().mockResolvedValue({ delivered: true }),
  } as unknown as DeliveryService;

  it('does not complete a job when a concurrent confirmation already changed escrow state', async () => {
    const escrow = {
      id: 'escrow-1',
      jobId: 'job-1',
      proId: 'pro-1',
      status: EscrowStatus.PROOF_SUBMITTED,
      job: { clientId: 'client-1' },
    };
    const tx = {
      escrowTransaction: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      job: { update: jest.fn() },
      auditEvent: { create: jest.fn() },
    };
    const prisma = {
      escrowTransaction: { findUnique: jest.fn().mockResolvedValue(escrow) },
      $transaction: jest.fn((callback: (client: any) => unknown) => callback(tx)),
    } as any;
    const service = new EscrowService(prisma, { signedUrl: (url: string) => url } as any, deliveryStub);

    await expect(service.confirm('client-1', { p_escrow_id: 'escrow-1' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(tx.job.update).not.toHaveBeenCalled();
    expect(tx.auditEvent.create).not.toHaveBeenCalled();
  });
});
