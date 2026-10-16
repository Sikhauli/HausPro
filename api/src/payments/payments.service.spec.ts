import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { createHmac } from 'crypto';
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
