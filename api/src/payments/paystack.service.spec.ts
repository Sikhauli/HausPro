import { ServiceUnavailableException } from '@nestjs/common';
import { PaystackService } from './paystack.service';

describe('PaystackService', () => {
  const config = {
    get: (key: string) => ({
      PAYSTACK_SECRET_KEY: 'sk_test_unit_test_only',
      NODE_ENV: 'test',
    } as Record<string, string>)[key],
  } as any;
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn() as any;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('initializes a ZAR checkout on the server with minor-unit amount and stable reference', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: true,
        data: {
          authorization_url: 'https://checkout.paystack.com/test-checkout',
          access_code: 'test-access',
          reference: 'payment-attempt-1',
        },
      }),
    });
    const service = new PaystackService(config);
    const result = await service.createCheckout({
      amountCents: 12345,
      currency: 'ZAR',
      email: 'client@example.test',
      externalReference: 'payment-attempt-1',
      paymentIntentId: 'payment-id',
      jobId: 'job-id',
    });

    expect(result).toEqual({
      providerReference: 'payment-attempt-1',
      checkoutUrl: 'https://checkout.paystack.com/test-checkout',
      mode: 'paystack-test',
    });
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('https://api.paystack.co/transaction/initialize');
    expect(JSON.parse(options.body)).toMatchObject({
      amount: '12345',
      currency: 'ZAR',
      email: 'client@example.test',
      reference: 'payment-attempt-1',
      metadata: { paymentIntentId: 'payment-id', jobId: 'job-id', service: 'HausPro' },
    });
    expect(options.headers.authorization).toBe('Bearer sk_test_unit_test_only');
  });

  it('rejects non-ZAR checkout before calling Paystack', async () => {
    const service = new PaystackService(config);
    await expect(service.createCheckout({
      amountCents: 12345,
      currency: 'USD',
      email: 'client@example.test',
      externalReference: 'payment-attempt-1',
      paymentIntentId: 'payment-id',
      jobId: 'job-id',
    })).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('rejects a Paystack response with a different reference', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: true, data: { authorization_url: 'https://checkout.paystack.com/test', reference: 'other-reference' } }),
    });
    const service = new PaystackService(config);
    await expect(service.createCheckout({
      amountCents: 1000,
      currency: 'ZAR',
      email: 'client@example.test',
      externalReference: 'payment-attempt-1',
      paymentIntentId: 'payment-id',
      jobId: 'job-id',
    })).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
