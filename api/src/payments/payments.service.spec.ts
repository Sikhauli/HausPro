import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { createHash, createHmac } from 'crypto';
import { PaymentsService } from './payments.service';

describe('PaymentsService webhook controls', () => {
  const secret = 'test-webhook-secret-that-is-at-least-32-characters';
  const config = { get: (key: string, fallback?: string) => key === 'PAYMENT_WEBHOOK_SECRET' ? secret : fallback } as any;
  const prisma = { $transaction: jest.fn(), providerWebhookEvent: { findUnique: jest.fn() } } as any;
  const delivery = { enqueueNotification: jest.fn() };
  const service = new PaymentsService(prisma, {} as any, config, delivery as any);

  it('rejects invalid webhook signatures before touching the database', async () => {
    const raw = Buffer.from(JSON.stringify({ eventId: 'evt-1', type: 'payment.succeeded', data: {} }));
    await expect(service.handleProviderWebhook(raw, '0'.repeat(64))).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects malformed JSON after verifying its signature', async () => {
    const raw = Buffer.from('{invalid-json');
    const signature = createHmac('sha256', secret).update(raw).digest('hex');
    await expect(service.handleProviderWebhook(raw, signature)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('requires amount, currency and provider reference on a successful event', async () => {
    const raw = Buffer.from(JSON.stringify({
      eventId: 'evt-2', type: 'payment.succeeded',
      data: { paymentIntentId: 'payment-1' },
    }));
    const signature = createHmac('sha256', secret).update(raw).digest('hex');
    await expect(service.handleProviderWebhook(raw, signature)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});


describe('PaymentsService authorization', () => {
  const authorizationConfig = { get: (_key: string, fallback?: string) => fallback } as any;
  const authorizationDelivery = { enqueueNotification: jest.fn() } as any;

  it('does not let a different client create a payment for another client job', async () => {
    const prisma = {
      job: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'job-1',
          clientId: 'job-owner',
          status: 'ACCEPTED',
          quotes: [{ id: 'quote-1', status: 'ACCEPTED', amountCents: 5000, currency: 'ZAR' }],
          client: { id: 'job-owner', email: 'owner@example.test', phone: null },
        }),
      },
      paymentIntent: { findUnique: jest.fn() },
    } as any;
    const service = new PaymentsService(prisma, {} as any, authorizationConfig, authorizationDelivery);

    await expect(service.create('different-user', { jobId: 'job-1', quoteId: 'quote-1' }))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.paymentIntent.findUnique).not.toHaveBeenCalled();
  });

  it('does not start checkout before a quote is accepted', async () => {
    const prisma = {
      job: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'job-1',
          clientId: 'client-1',
          status: 'OPEN',
          quotes: [],
          client: { id: 'client-1', email: 'client@example.test', phone: null },
        }),
      },
      paymentIntent: { findUnique: jest.fn() },
    } as any;
    const service = new PaymentsService(prisma, {} as any, authorizationConfig, authorizationDelivery);

    await expect(service.create('client-1', { jobId: 'job-1', quoteId: 'quote-1' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.paymentIntent.findUnique).not.toHaveBeenCalled();
  });
});


describe('PaymentsService webhook idempotency and reconciliation', () => {
  const secret = 'test-webhook-secret-that-is-at-least-32-characters';

  const sign = (raw: Buffer) => createHmac('sha256', secret).update(raw).digest('hex');

  it('acknowledges a duplicate processed webhook with the same payload hash', async () => {
    const raw = Buffer.from(JSON.stringify({
      eventId: 'evt-duplicate',
      type: 'payment.failed',
      data: { paymentIntentId: 'payment-1' },
    }));
    const payloadHash = createHash('sha256').update(raw).digest('hex');
    const prisma = {
      $transaction: jest.fn().mockRejectedValue(Object.assign(new Error('duplicate'), { code: 'P2002' })),
      providerWebhookEvent: {
        findUnique: jest.fn().mockResolvedValue({ status: 'PROCESSED', payloadHash }),
      },
    } as any;
    const service = new PaymentsService(
      prisma,
      {} as any,
      { get: (key: string, fallback?: string) => key === 'PAYMENT_WEBHOOK_SECRET' ? secret : fallback } as any,
      { enqueueNotification: jest.fn() } as any,
    );

    await expect(service.handleProviderWebhook(raw, sign(raw))).resolves.toMatchObject({
      received: true,
      duplicate: true,
      eventId: 'evt-duplicate',
    });
    expect(prisma.providerWebhookEvent.findUnique).toHaveBeenCalledTimes(1);
  });

  it('rejects a successful provider event whose amount differs from the stored payment', async () => {
    const raw = Buffer.from(JSON.stringify({
      eventId: 'evt-wrong-amount',
      type: 'payment.succeeded',
      data: {
        paymentIntentId: 'payment-1',
        providerReference: 'provider-1',
        amountCents: 4999,
        currency: 'ZAR',
      },
    }));
    const tx = {
      providerWebhookEvent: {
        create: jest.fn().mockResolvedValue({ id: 'event-1' }),
        update: jest.fn(),
      },
      paymentAttempt: { findUnique: jest.fn().mockResolvedValue(null), findFirst: jest.fn().mockResolvedValue(null) },
      paymentIntent: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'payment-1',
          jobId: 'job-1',
          provider: 'stitch',
          providerReference: null,
          status: 'PROCESSING',
          amountCents: 5000,
          currency: 'ZAR',
          job: {
            clientId: 'client-1',
            quotes: [{ id: 'quote-1', proId: 'pro-1', amountCents: 5000, currency: 'ZAR', status: 'ACCEPTED' }],
          },
          attempts: [],
        }),
      },
    };
    const prisma = {
      $transaction: jest.fn((callback: (client: any) => unknown) => callback(tx)),
      providerWebhookEvent: { findUnique: jest.fn() },
    } as any;
    const service = new PaymentsService(
      prisma,
      {} as any,
      { get: (key: string, fallback?: string) => key === 'PAYMENT_WEBHOOK_SECRET' ? secret : fallback } as any,
      { enqueueNotification: jest.fn() } as any,
    );

    await expect(service.handleProviderWebhook(raw, sign(raw))).rejects.toBeInstanceOf(ConflictException);
    expect(tx.paymentIntent.findUnique).toHaveBeenCalledTimes(1);
    expect(tx.providerWebhookEvent.update).not.toHaveBeenCalled();
  });
});
