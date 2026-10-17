import { ConflictException, ForbiddenException } from '@nestjs/common';
import { JobStatus, PaymentStatus, Role } from '@prisma/client';
import { JobsService } from './jobs.service';

describe('JobsService lifecycle controls', () => {
  it('does not allow cancellation after checkout/payment processing starts', async () => {
    const prisma = {
      job: { findUnique: jest.fn().mockResolvedValue({
        id: 'job-1', clientId: 'client-1', status: JobStatus.ACCEPTED,
        paymentIntent: { id: 'payment-1', status: PaymentStatus.PROCESSING }, escrow: null,
      }) },
      $transaction: jest.fn(),
    } as any;
    const service = new JobsService(prisma, {} as any);
    await expect(service.cancel('client-1', 'job-1', 'changed my mind')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });


  it('returns the canonical job when concurrent creates race on the unique client key', async () => {
    const canonical = { id: 'job-canonical', clientId: 'client-1', clientGeneratedUuid: 'request-key', quotes: [] };
    const prisma = {
      job: {
        findFirst: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(canonical),
        create: jest.fn().mockRejectedValue({ code: 'P2002' }),
      },
    } as any;
    const service = new JobsService(prisma, {} as any);
    await expect(service.create('client-1', {
      clientGeneratedUuid: 'request-key', title: 'Repair door', description: 'Fix the front door lock',
    })).resolves.toEqual(canonical);
    expect(prisma.job.create).toHaveBeenCalledTimes(1);
  });

  it('requires a verified professional before accepting a quote', async () => {
    const prisma = {
      job: { findUnique: jest.fn().mockResolvedValue({ id: 'job-1', clientId: 'client-1', status: JobStatus.OPEN }) },
      verification: { findUnique: jest.fn().mockResolvedValueOnce({ status: 'VERIFIED' }).mockResolvedValueOnce({ status: 'PENDING_REVIEW' }) },
      quote: { upsert: jest.fn() },
    } as any;
    const service = new JobsService(prisma, {} as any);
    await expect(service.quote('pro-1', { jobId: 'job-1', amountCents: 5000, currency: 'ZAR' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.quote.upsert).not.toHaveBeenCalled();
  });

  it('does not allow a submitted quote to be repriced after it may have been shown to a client', async () => {
    const prisma = {
      job: { findUnique: jest.fn().mockResolvedValue({ id: 'job-1', clientId: 'client-1', status: JobStatus.OPEN }) },
      verification: { findUnique: jest.fn().mockResolvedValue({ status: 'VERIFIED' }) },
      quote: { findUnique: jest.fn().mockResolvedValue({ id: 'quote-1', status: 'SUBMITTED', amountCents: 5000, currency: 'ZAR', message: 'Repair' }) },
      $transaction: jest.fn(),
    } as any;
    const service = new JobsService(prisma, {} as any);
    await expect(service.quote('pro-1', { jobId: 'job-1', amountCents: 7000, currency: 'ZAR', message: 'Repair' })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('checks the quote cap and inserts in a serializable transaction', async () => {
    const tx = {
      job: { findUnique: jest.fn().mockResolvedValue({ id: 'job-1', status: JobStatus.OPEN }) },
      quote: { count: jest.fn().mockResolvedValue(2), create: jest.fn().mockResolvedValue({ id: 'quote-1' }) },
    };
    const prisma = {
      job: { findUnique: jest.fn().mockResolvedValue({ id: 'job-1', clientId: 'client-1', status: JobStatus.OPEN }) },
      verification: { findUnique: jest.fn().mockResolvedValue({ status: 'VERIFIED' }) },
      quote: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(async (callback: any, options: any) => { expect(options.isolationLevel).toBe('Serializable'); return callback(tx); }),
    } as any;
    const service = new JobsService(prisma, {} as any);
    await expect(service.quote('pro-1', { jobId: 'job-1', amountCents: 5000, currency: 'ZAR' })).resolves.toEqual({ id: 'quote-1' });
    expect(tx.quote.count).toHaveBeenCalledTimes(1);
    expect(tx.quote.create).toHaveBeenCalledTimes(1);
  });

});


describe('JobsService authorization', () => {
  it('does not allow a client to read another client’s job', async () => {
    const prisma = {
      job: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'job-1',
          clientId: 'owner-client',
          status: JobStatus.OPEN,
          quotes: [],
          escrow: null,
          paymentIntent: null,
        }),
      },
    } as any;
    const service = new JobsService(prisma, {} as any);

    await expect(service.get('different-client', Role.CLIENT, 'job-1'))
      .rejects.toBeInstanceOf(ForbiddenException);
  });
});
