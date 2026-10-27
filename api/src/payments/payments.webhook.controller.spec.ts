import { ForbiddenException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { PaymentsWebhookController } from './payments.webhook.controller';

describe('Paystack webhook controller', () => {
  const internalSecret = 'internal-payment-secret-at-least-32-characters';
  const config = { get: (key: string) => key === 'PAYMENT_WEBHOOK_SECRET' ? internalSecret : undefined } as any;
  const paystack = {
    verifyWebhookSignature: jest.fn().mockReturnValue(true),
    verifyTransaction: jest.fn().mockResolvedValue({
      reference: 'hauspro-attempt-1',
      status: 'success',
      amount: 12500,
      currency: 'ZAR',
    }),
  };
  const payments = { handleProviderWebhook: jest.fn().mockResolvedValue({ received: true, processed: true }) };
  const payouts = { handleProviderRefund: jest.fn().mockResolvedValue({ received: true, processed: true }), handleProviderDisbursement: jest.fn().mockResolvedValue({ received: true, processed: true }) };
  const controller = new PaymentsWebhookController(payments as any, paystack as any, config, payouts as any);

  beforeEach(() => {
    jest.clearAllMocks();
    payouts.handleProviderRefund.mockClear();
    paystack.verifyWebhookSignature.mockReturnValue(true);
    paystack.verifyTransaction.mockResolvedValue({
      reference: 'hauspro-attempt-1', status: 'success', amount: 12500, currency: 'ZAR',
    });
  });

  it('verifies a successful transaction with Paystack before forwarding a canonical event', async () => {
    const rawBody = Buffer.from(JSON.stringify({
      event: 'charge.success',
      data: { reference: 'hauspro-attempt-1', status: 'success', amount: 12500, currency: 'ZAR' },
    }));
    const request = { rawBody } as any;
    await controller.receive(request, 'signature');

    expect(paystack.verifyTransaction).toHaveBeenCalledWith('hauspro-attempt-1');
    const [canonicalBody, signature] = payments.handleProviderWebhook.mock.calls[0];
    const event = JSON.parse(canonicalBody.toString('utf8'));
    expect(event).toMatchObject({
      eventId: 'charge.success_hauspro-attempt-1',
      type: 'payment.succeeded',
      data: {
        externalReference: 'hauspro-attempt-1',
        providerReference: 'hauspro-attempt-1',
        amountCents: 12500,
        currency: 'ZAR',
      },
    });
    expect(signature).toBe(createHmac('sha256', internalSecret).update(canonicalBody).digest('hex'));
  });

  it('rejects a forged signature before verifying or processing a transaction', async () => {
    paystack.verifyWebhookSignature.mockReturnValue(false);
    const rawBody = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'hauspro-attempt-1' } }));
    await expect(controller.receive({ rawBody } as any, 'bad-signature')).rejects.toBeInstanceOf(ForbiddenException);
    expect(paystack.verifyTransaction).not.toHaveBeenCalled();
    expect(payments.handleProviderWebhook).not.toHaveBeenCalled();
  });

  it('routes signed Paystack refund events to the refund state machine', async () => {
    const rawBody = Buffer.from(JSON.stringify({
      event: 'refund.processed',
      data: { status: 'processed', transaction_reference: 'hauspro-attempt-1', refund_reference: '123456', amount: '12500', currency: 'ZAR' },
    }));
    const result = await controller.receive({ rawBody } as any, 'signature');
    expect(payouts.handleProviderRefund).toHaveBeenCalledWith({
      providerReference: '123456',
      transactionReference: 'hauspro-attempt-1',
      status: 'processed',
      reason: undefined,
      amountCents: 12500,
      currency: 'ZAR',
    });
    expect(result).toEqual({ received: true, processed: true });
    expect(payments.handleProviderWebhook).not.toHaveBeenCalled();
  });

  it('routes signed Paystack transfer events with amount and currency to the payout state machine', async () => {
    const rawBody = Buffer.from(JSON.stringify({ event: 'transfer.success', data: { status: 'success', reference: 'hp_0123456789abcdef0123456789abcdef', amount: '12500', currency: 'ZAR' } }));
    const result = await controller.receive({ rawBody } as any, 'signature');
    expect(payouts.handleProviderDisbursement).toHaveBeenCalledWith({ provider: 'paystack', providerReference: 'hp_0123456789abcdef0123456789abcdef', status: 'DisbursementCompleted', reason: undefined, amountCents: 12500, currency: 'ZAR' });
    expect(result).toEqual({ received: true, processed: true });
  });

  it('rejects a successful webhook when amount or currency differs from Paystack verification', async () => {
    paystack.verifyTransaction.mockResolvedValue({
      reference: 'hauspro-attempt-1', status: 'success', amount: 12000, currency: 'ZAR',
    });
    const rawBody = Buffer.from(JSON.stringify({
      event: 'charge.success',
      data: { reference: 'hauspro-attempt-1', status: 'success', amount: 12500, currency: 'ZAR' },
    }));
    await expect(controller.receive({ rawBody } as any, 'signature')).rejects.toThrow('does not match');
    expect(payments.handleProviderWebhook).not.toHaveBeenCalled();
  });
});
