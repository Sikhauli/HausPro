import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { EscrowStatus } from '@prisma/client';
import { DisputesService } from './disputes.service';

describe('DisputesService transaction guards', () => {
  const escrow = {
    id: 'escrow-1',
    jobId: 'job-1',
    proId: 'pro-1',
    status: EscrowStatus.PROOF_SUBMITTED,
    job: { id: 'job-1', clientId: 'client-1' },
  };

  const makeService = (claimCount = 1) => {
    const tx = {
      escrowTransaction: { updateMany: jest.fn().mockResolvedValue({ count: claimCount }) },
      job: { update: jest.fn().mockResolvedValue({ id: 'job-1' }) },
      dispute: { create: jest.fn().mockResolvedValue({ id: 'dispute-1', jobId: 'job-1' }) },
      auditEvent: { create: jest.fn().mockResolvedValue({ id: 'audit-1' }) },
    };
    const prisma = {
      escrowTransaction: { findUnique: jest.fn().mockResolvedValue(escrow) },
      dispute: { findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) => callback(tx)),
    } as any;
    return { service: new DisputesService(prisma), prisma, tx };
  };

  it('rejects users who are not a party to the escrow', async () => {
    const { service, prisma } = makeService();
    await expect(service.open('intruder', { job_id: 'job-1', reason: 'Work was not completed as agreed.' }))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('atomically claims eligible escrow before creating the dispute', async () => {
    const { service, tx } = makeService();
    await expect(service.open('client-1', { job_id: 'job-1', reason: 'Work was not completed as agreed.' }))
      .resolves.toMatchObject({ id: 'dispute-1' });
    expect(tx.escrowTransaction.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'escrow-1', status: { in: [EscrowStatus.LOCKED, EscrowStatus.PROOF_SUBMITTED, EscrowStatus.CONFIRMED] } },
      data: { status: EscrowStatus.DISPUTED },
    }));
    expect(tx.dispute.create).toHaveBeenCalledTimes(1);
    expect(tx.auditEvent.create).toHaveBeenCalledTimes(1);
  });

  it('does not create a dispute if another transaction already changed escrow state', async () => {
    const { service, tx } = makeService(0);
    await expect(service.open('client-1', { job_id: 'job-1', reason: 'Work was not completed as agreed.' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(tx.dispute.create).not.toHaveBeenCalled();
    expect(tx.auditEvent.create).not.toHaveBeenCalled();
  });

  it('rejects an already-active dispute before starting a new transaction', async () => {
    const { service, prisma, tx } = makeService();
    prisma.dispute.findFirst.mockResolvedValue({ id: 'existing-dispute', status: 'OPEN' });
    await expect(service.open('client-1', { job_id: 'job-1', reason: 'Work was not completed as agreed.' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.dispute.create).not.toHaveBeenCalled();
  });
});
