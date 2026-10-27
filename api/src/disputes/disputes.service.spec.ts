import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { EscrowStatus, JobStatus } from '@prisma/client';
import { DisputesService } from './disputes.service';

describe('DisputesService', () => {
  it('atomically marks funded escrow and job disputed when a participant opens a dispute', async () => {
    const escrow = {
      id: 'escrow-1', jobId: 'job-1', proId: 'pro-1',
      status: EscrowStatus.LOCKED, job: { id: 'job-1', clientId: 'client-1' },
    };
    const tx = {
      escrowTransaction: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      job: { update: jest.fn().mockResolvedValue({ id: 'job-1', status: JobStatus.DISPUTED }) },
      dispute: { create: jest.fn().mockResolvedValue({ id: 'dispute-1', status: 'OPEN' }) },
      auditEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      escrowTransaction: { findUnique: jest.fn().mockResolvedValue(escrow) },
      dispute: { findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn((callback: (value: typeof tx) => unknown) => callback(tx)),
    } as any;
    const service = new DisputesService(prisma);

    await expect(service.open('client-1', { job_id: 'job-1', reason: 'Work is incomplete' }))
      .resolves.toMatchObject({ id: 'dispute-1', status: 'OPEN' });
    expect(tx.escrowTransaction.updateMany).toHaveBeenCalledWith({
      where: { id: 'escrow-1', status: { in: [EscrowStatus.LOCKED, EscrowStatus.PROOF_SUBMITTED, EscrowStatus.CONFIRMED] } },
      data: { status: EscrowStatus.DISPUTED },
    });
    expect(tx.job.update).toHaveBeenCalledWith({ where: { id: 'job-1' }, data: { status: JobStatus.DISPUTED } });
  });

  it('does not allow a non-participant to open a dispute', async () => {
    const prisma = {
      escrowTransaction: { findUnique: jest.fn().mockResolvedValue({
        id: 'escrow-1', jobId: 'job-1', proId: 'pro-1', status: EscrowStatus.LOCKED,
        job: { id: 'job-1', clientId: 'client-1' },
      }) },
      dispute: { findFirst: jest.fn() },
      $transaction: jest.fn(),
    } as any;
    const service = new DisputesService(prisma);
    await expect(service.open('attacker-1', { job_id: 'job-1', reason: 'Fraud' }))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('prevents a second active dispute for the same job', async () => {
    const prisma = {
      escrowTransaction: { findUnique: jest.fn().mockResolvedValue({
        id: 'escrow-1', jobId: 'job-1', proId: 'pro-1', status: EscrowStatus.LOCKED,
        job: { id: 'job-1', clientId: 'client-1' },
      }) },
      dispute: { findFirst: jest.fn().mockResolvedValue({ id: 'existing-dispute', status: 'OPEN' }) },
      $transaction: jest.fn(),
    } as any;
    const service = new DisputesService(prisma);
    await expect(service.open('client-1', { job_id: 'job-1', reason: 'Still unresolved' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
