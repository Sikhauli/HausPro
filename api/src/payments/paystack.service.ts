import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type PaystackEnvelope<T> = { status?: boolean; message?: string; data?: T };
type PaystackInitialize = { authorization_url?: string; access_code?: string; reference?: string };
type PaystackTransaction = {
  id?: number | string;
  status?: string;
  reference?: string;
  amount?: number;
  currency?: string;
  paid_at?: string | null;
  customer?: { email?: string };
};
type PaystackRefund = { id?: number | string; status?: string };

@Injectable()
export class PaystackService {
  constructor(private readonly config: ConfigService) {}

  private get secretKey(): string {
    const key = this.config.get<string>('PAYSTACK_SECRET_KEY');
    if (!key || !key.startsWith('sk_test_')) throw new ServiceUnavailableException('A Paystack test secret key (sk_test_) is required for this staging integration');
    return key;
  }

  private async request<T>(path: string, method: 'GET' | 'POST', body?: Record<string, unknown>): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`https://api.paystack.co${path}`, {
        method,
        headers: {
          authorization: `Bearer ${this.secretKey}`,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ServiceUnavailableException('Paystack could not be reached; payment remains pending reconciliation');
    }
    let envelope: PaystackEnvelope<T>;
    try {
      envelope = await response.json() as PaystackEnvelope<T>;
    } catch {
      throw new ServiceUnavailableException('Paystack returned an unreadable response');
    }
    if (!response.ok || envelope.status !== true || envelope.data == null) {
      throw new ServiceUnavailableException(`Paystack request failed (HTTP ${response.status})`);
    }
    return envelope.data;
  }

  async createCheckout(input: {
    amountCents: number;
    currency: string;
    email: string;
    externalReference: string;
    paymentIntentId: string;
    jobId: string;
  }) {
    if (input.currency.toUpperCase() !== 'ZAR') {
      throw new ServiceUnavailableException('HausPro Paystack staging supports ZAR only');
    }
    if (!Number.isSafeInteger(input.amountCents) || input.amountCents < 100) {
      throw new ServiceUnavailableException('Paystack payments must be at least ZAR 1.00');
    }
    if (!input.email || !input.externalReference || !/^[A-Za-z0-9.=-]+$/.test(input.externalReference)) {
      throw new ServiceUnavailableException('Paystack checkout requires a valid email and transaction reference');
    }
    const callbackUrl = this.config.get<string>('PAYSTACK_CALLBACK_URL');
    if (callbackUrl && this.config.get<string>('NODE_ENV') === 'production' && new URL(callbackUrl).protocol !== 'https:') {
      throw new ServiceUnavailableException('Production Paystack callback URL must use HTTPS');
    }
    const transaction = await this.request<PaystackInitialize>('/transaction/initialize', 'POST', {
      email: input.email,
      amount: String(input.amountCents),
      currency: 'ZAR',
      reference: input.externalReference,
      ...(callbackUrl ? { callback_url: callbackUrl } : {}),
      metadata: {
        paymentIntentId: input.paymentIntentId,
        jobId: input.jobId,
        service: 'HausPro',
      },
    });
    if (!transaction.authorization_url || transaction.reference !== input.externalReference) {
      throw new ServiceUnavailableException('Paystack did not return the expected checkout reference');
    }
    return {
      providerReference: transaction.reference,
      checkoutUrl: transaction.authorization_url,
      mode: 'paystack-test' as const,
    };
  }

  async verifyTransaction(reference: string): Promise<PaystackTransaction> {
    if (!reference || reference.length > 255) throw new ServiceUnavailableException('Invalid Paystack transaction reference');
    const transaction = await this.request<PaystackTransaction>(
      `/transaction/verify/${encodeURIComponent(reference)}`,
      'GET',
    );
    if (transaction.reference !== reference) {
      throw new ServiceUnavailableException('Paystack verification reference did not match');
    }
    return transaction;
  }

  async createRefund(input: { transactionReference: string; amountCents: number; currency: string }) {
    if (input.currency.toUpperCase() !== 'ZAR') {
      throw new ServiceUnavailableException('HausPro Paystack refunds support ZAR only');
    }
    if (!Number.isSafeInteger(input.amountCents) || input.amountCents < 100) {
      throw new ServiceUnavailableException('Paystack refunds must be at least ZAR 1.00');
    }
    const refund = await this.request<PaystackRefund>('/refund', 'POST', {
      transaction: input.transactionReference,
      amount: input.amountCents,
    });
    if (refund.id == null) throw new ServiceUnavailableException('Paystack did not return a refund identifier');
    return { providerReference: String(refund.id), status: refund.status || 'pending' };
  }
}
