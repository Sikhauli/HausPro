import { ServiceUnavailableException } from '@nestjs/common';
import { StitchService } from './stitch.service';

describe('StitchService safety gates', () => {
  it('does not contact Stitch in explicit mock mode and labels checkout as mock', async () => {
    const config = { get: (key: string, fallback?: string) => key === 'STITCH_MODE' ? 'mock' : fallback } as any;
    const service = new StitchService(config);
    const result = await service.createCheckout({ paymentIntentId: 'payment-1', amountCents: 2500, currency: 'ZAR' });
    expect(result.mode).toBe('mock');
    expect(result.providerReference).toMatch(/^mock_/);
  });

  it('refuses payouts unless the real provider and payout flag are enabled', async () => {
    const config = { get: (key: string, fallback?: string) => key === 'STITCH_MODE' ? 'mock' : key === 'STITCH_PAYOUTS_ENABLED' ? 'false' : fallback } as any;
    const service = new StitchService(config);
    await expect(service.createDisbursement({ nonce: 'payout-1', amountCents: 2500, currency: 'ZAR', accountHolder: 'Test User', accountNumber: '123456789', bankId: 'fnb' })).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects unsupported currency for real Pay By Bank', async () => {
    const config = { get: (key: string, fallback?: string) => key === 'STITCH_MODE' ? 'real' : fallback } as any;
    const service = new StitchService(config);
    await expect(service.createCheckout({ paymentIntentId: 'payment-1', amountCents: 2500, currency: 'USD' })).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
