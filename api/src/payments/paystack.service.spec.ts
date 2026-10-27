import { ServiceUnavailableException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { PaystackService } from './paystack.service';

function config(values: Record<string, string>) {
  return { get: (key: string, fallback?: string) => values[key] ?? fallback } as any;
}

describe('PaystackService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('keeps checkout local and clearly marked as mock without contacting Paystack', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const service = new PaystackService(config({ PAYSTACK_MODE: 'mock' }));
    const result = await service.createCheckout({
      externalReference: 'hauspro-payment-attempt-1',
      amountCents: 12500,
      currency: 'ZAR',
      payerEmail: 'client@example.test',
      payerId: 'client-1',
      jobId: 'job-1',
    });
    expect(result.mode).toBe('mock');
    expect(result.checkoutUrl).toContain('example.invalid');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('initializes sandbox checkout using integer cents and a server-owned reference', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: true, data: {
        authorization_url: 'https://checkout.paystack.com/example',
        reference: 'hauspro-attempt-1',
      } }),
    } as Response);
    const service = new PaystackService(config({
      PAYSTACK_MODE: 'test',
      PAYSTACK_SECRET_KEY: 'sk_test_example',
      PAYSTACK_CALLBACK_URL: 'https://dev.example.test/payment/callback',
      NODE_ENV: 'test',
    }));

    const result = await service.createCheckout({
      externalReference: 'hauspro-attempt-1',
      amountCents: 12500,
      currency: 'ZAR',
      payerEmail: 'client@example.test',
      payerId: 'client-1',
      jobId: 'job-1',
    });

    expect(result).toEqual({
      mode: 'test',
      providerReference: 'hauspro-attempt-1',
      checkoutUrl: 'https://checkout.paystack.com/example',
    });
    const request = fetchSpy.mock.calls[0][1];
    expect(request?.method).toBe('POST');
    expect(JSON.parse(String(request?.body))).toMatchObject({
      amount: 12500,
      currency: 'ZAR',
      reference: 'hauspro-attempt-1',
      email: 'client@example.test',
    });
    expect(String((request?.headers as Record<string, string>).authorization)).toBe('Bearer sk_test_example');
  });

  it('creates a Paystack refund in minor units and records a reconciliation nonce', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: true, data: { id: 123456, status: 'pending', amount: 12500, currency: 'ZAR' } }),
    } as Response);
    const service = new PaystackService(config({
      PAYSTACK_MODE: 'test', PAYSTACK_SECRET_KEY: 'sk_test_example', NODE_ENV: 'test',
    }));
    const result = await service.createRefund({
      transactionReference: 'hauspro-attempt-1', amountCents: 12500, currency: 'ZAR',
      nonce: 'hauspro-refund-dispute-attempt-1', reason: 'Dispute resolution',
    });
    expect(result).toEqual({ providerReference: '123456', status: 'pending', amountCents: 12500, currency: 'ZAR' });
    expect(fetchSpy).toHaveBeenCalledWith('https://api.paystack.co/refund', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(String(fetchSpy.mock.calls[0][1]?.body))).toMatchObject({
      transaction: 'hauspro-attempt-1', amount: 12500, currency: 'ZAR',
      merchant_note: 'HausPro refund hauspro-refund-dispute-attempt-1',
    });
  });

  it('does not create refunds in mock mode', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const service = new PaystackService(config({ PAYSTACK_MODE: 'mock' }));
    await expect(service.createRefund({
      transactionReference: 'payment-ref', amountCents: 5000, currency: 'ZAR',
      nonce: 'refund-nonce', reason: 'Approved dispute',
    })).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('verifies webhook signatures against the exact raw body', () => {
    const secret = 'sk_test_webhook-secret';
    const service = new PaystackService(config({ PAYSTACK_MODE: 'test', PAYSTACK_SECRET_KEY: secret }));
    const body = Buffer.from('{"event":"charge.success","data":{"reference":"abc"}}');
    const signature = createHmac('sha512', secret).update(body).digest('hex');
    expect(service.verifyWebhookSignature(body, signature)).toBe(true);
    expect(service.verifyWebhookSignature(body, '0'.repeat(128))).toBe(false);
    expect(service.verifyWebhookSignature(Buffer.from(body.toString() + ' '), signature)).toBe(false);
  });

  it('refuses to use a live key until live payments are explicitly enabled', async () => {
    const service = new PaystackService(config({
      PAYSTACK_MODE: 'live',
      PAYSTACK_SECRET_KEY: 'sk_live_example',
      PAYSTACK_LIVE_PAYMENTS_ENABLED: 'false',
    }));
    await expect(service.createCheckout({
      externalReference: 'hauspro-attempt-1',
      amountCents: 12500,
      currency: 'ZAR',
      payerEmail: 'client@example.test',
      payerId: 'client-1',
      jobId: 'job-1',
    })).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('validates a South African bank account without persisting identity details', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true, status: 200,
      json: async () => ({ status: true, data: {
        verified: true, accountAcceptsCredits: true, accountHolderMatch: true, accountOpen: true,
        verificationMessage: 'Account is verified successfully',
      } }),
    } as Response);
    const service = new PaystackService(config({ PAYSTACK_MODE: 'test', PAYSTACK_SECRET_KEY: 'sk_test_example' }));
    const result = await service.validateSouthAfricanAccount({
      bankCode: '632005', accountNumber: '0123456789', accountName: 'Ann Bron',
      accountType: 'personal', documentType: 'identityNumber', documentNumber: '1234567890123',
    });
    expect(result.verified).toBe(true);
    expect(JSON.parse(String(fetchSpy.mock.calls[0][1]?.body))).toMatchObject({
      bank_code: '632005', country_code: 'ZA', account_number: '0123456789',
      account_name: 'Ann Bron', document_type: 'identityNumber', document_number: '1234567890123',
    });
  });

  it('creates a South African transfer recipient using the verified BASA type', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true, status: 200, json: async () => ({ status: true, data: { recipient_code: 'RCP_test123' } }),
    } as Response);
    const service = new PaystackService(config({ PAYSTACK_MODE: 'test', PAYSTACK_SECRET_KEY: 'sk_test_example' }));
    const result = await service.createSouthAfricanTransferRecipient({
      name: 'Ann Bron', accountNumber: '0123456789', bankCode: '632005', description: 'HausPro professional',
    });
    expect(result.recipientCode).toBe('RCP_test123');
    expect(JSON.parse(String(fetchSpy.mock.calls[0][1]?.body))).toMatchObject({
      type: 'basa', name: 'Ann Bron', account_number: '0123456789', bank_code: '632005', currency: 'ZAR',
    });
  });

  it('uses a stable bounded transfer reference and refuses transfers when payout is disabled', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const disabled = new PaystackService(config({
      PAYSTACK_MODE: 'test', PAYSTACK_SECRET_KEY: 'sk_test_example', PAYSTACK_PAYOUTS_ENABLED: 'false',
    }));
    const input = {
      nonce: 'hauspro-payout-long-internal-nonce', amountCents: 12500, currency: 'ZAR',
      recipientCode: 'RCP_test123', reason: 'Professional payout',
    };
    await expect(disabled.initiateTransfer(input)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy.mockImplementation(async (_input, init) => {
      const requestBody = JSON.parse(String(init?.body));
      return {
        ok: true, status: 200, json: async () => ({ status: true, data: { reference: requestBody.reference, status: 'pending' } }),
      } as Response;
    });
    const enabled = new PaystackService(config({
      PAYSTACK_MODE: 'test', PAYSTACK_SECRET_KEY: 'sk_test_example', PAYSTACK_PAYOUTS_ENABLED: 'true',
    }));
    const result = await enabled.initiateTransfer(input);
    const reference = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body)).reference as string;
    expect(result).toEqual({ providerReference: reference, status: 'pending' });
    expect(reference).toMatch(/^hp_[a-f0-9]{32}$/);
    expect(reference.length).toBeGreaterThanOrEqual(16);
    expect(reference.length).toBeLessThanOrEqual(50);
    expect(JSON.parse(String(fetchSpy.mock.calls[0][1]?.body))).toMatchObject({
      source: 'balance', amount: 12500, currency: 'ZAR', recipient: 'RCP_test123', reference,
    });
    expect((await enabled.initiateTransfer(input)).providerReference).toBe(reference);
  });
  it('returns a reconciliation-required error for an ambiguous provider timeout', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockRejectedValue(new Error('socket timed out'));
    const service = new PaystackService(config({
      PAYSTACK_MODE: 'test', PAYSTACK_SECRET_KEY: 'sk_test_example',
    }));

    await expect(service.verifyTransaction('transaction-ref-1')).rejects.toThrow(
      'Paystack is temporarily unreachable; payment status must be reconciled before retrying',
    );
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.paystack.co/transaction/verify/transaction-ref-1',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('keeps live payout transfers disabled even if the general payout switch is enabled', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const service = new PaystackService(config({
      PAYSTACK_MODE: 'live',
      PAYSTACK_SECRET_KEY: 'sk_live_example',
      PAYSTACK_PAYOUTS_ENABLED: 'true',
      PAYSTACK_LIVE_PAYOUTS_ENABLED: 'false',
    }));

    await expect(service.initiateTransfer({
      nonce: 'live-payout-attempt', amountCents: 12500, currency: 'ZAR',
      recipientCode: 'RCP_live', reason: 'Must remain disabled',
    })).rejects.toThrow('Live Paystack transfers are explicitly disabled');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

});
