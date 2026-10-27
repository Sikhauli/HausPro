import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, timingSafeEqual } from 'crypto';

type PaystackEnvelope<T> = {
  status?: boolean;
  message?: string;
  data?: T;
};

export type PaystackTransaction = {
  id?: number;
  status?: string;
  reference?: string;
  amount?: number;
  currency?: string;
  domain?: string;
  paid_at?: string | null;
};

export type PaystackRefund = {
  id?: number | string;
  status?: string;
  transaction_reference?: string;
  refund_reference?: string | null;
  transaction?: { reference?: string } | number | string;
  amount?: number;
  currency?: string;
  merchant_note?: string | null;
  reason?: string | null;
};

@Injectable()
export class PaystackService {
  private readonly logger = new Logger(PaystackService.name);
  private readonly apiBase = 'https://api.paystack.co';

  constructor(private readonly config: ConfigService) {}

  get mode(): 'mock' | 'test' | 'live' {
    return this.config.get<'mock' | 'test' | 'live'>('PAYSTACK_MODE', 'mock');
  }

  private secretKey(): string {
    const key = this.config.get<string>('PAYSTACK_SECRET_KEY');
    if (!key) throw new ServiceUnavailableException('Paystack secret key is not configured');
    if (this.mode === 'test' && !key.startsWith('sk_test_')) {
      throw new ServiceUnavailableException('PAYSTACK_MODE=test requires a Paystack test secret key');
    }
    if (this.mode === 'live') {
      if (!key.startsWith('sk_live_') || this.config.get<string>('PAYSTACK_LIVE_PAYMENTS_ENABLED') !== 'true') {
        throw new ServiceUnavailableException('Live Paystack payments are disabled until explicitly enabled');
      }
    }
    return key;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const key = this.secretKey();
    let response: Response;
    try {
      response = await fetch(`${this.apiBase}${path}`, {
        ...init,
        headers: {
          authorization: `Bearer ${key}`,
          'content-type': 'application/json',
          ...init.headers,
        },
        signal: AbortSignal.timeout(12_000),
      });
    } catch {
      throw new ServiceUnavailableException('Paystack is temporarily unreachable; payment status must be reconciled before retrying');
    }

    let payload: PaystackEnvelope<T>;
    try {
      payload = await response.json() as PaystackEnvelope<T>;
    } catch {
      throw new ServiceUnavailableException('Paystack returned an invalid response');
    }

    if (!response.ok || payload.status !== true || payload.data === undefined) {
      this.logger.warn(`paystack.request_failed status=${response.status} endpoint=${path}`);
      if (response.status === 400 && /not found|invalid reference/i.test(payload.message || '')) {
        throw new PaystackReferenceNotFoundError();
      }
      throw new ServiceUnavailableException('Paystack rejected the request; the financial operation remains pending reconciliation');
    }
    return payload.data;
  }

  async createCheckout(input: {
    externalReference: string;
    amountCents: number;
    currency: string;
    payerEmail: string;
    payerId: string;
    callbackUrl?: string;
    jobId: string;
  }): Promise<{ providerReference: string; checkoutUrl: string; mode: 'mock' | 'test' | 'live' }> {
    if (this.mode === 'mock') {
      return {
        providerReference: `mock-${input.externalReference}`,
        checkoutUrl: `https://example.invalid/haus/mock-payment/${encodeURIComponent(input.externalReference)}`,
        mode: 'mock',
      };
    }
    if (!Number.isSafeInteger(input.amountCents) || input.amountCents < 100) {
      throw new ServiceUnavailableException('Paystack checkout amount must be at least ZAR 1.00 in integer cents');
    }
    if (input.currency.toUpperCase() !== 'ZAR') {
      throw new ServiceUnavailableException('Haus Pro Paystack checkout currently supports ZAR only');
    }
    const callbackUrl = input.callbackUrl || this.config.get<string>('PAYSTACK_CALLBACK_URL');
    if (!callbackUrl) throw new ServiceUnavailableException('PAYSTACK_CALLBACK_URL must be configured');
    const parsed = new URL(callbackUrl);
    if (this.config.get<string>('NODE_ENV') === 'production' && parsed.protocol !== 'https:') {
      throw new ServiceUnavailableException('Production Paystack callback URL must use HTTPS');
    }

    // Paystack expects amounts in the currency's minor unit (cents for ZAR).
    // Use a unique, URL-safe reference for each attempt and never trust a client amount.
    const reference = input.externalReference.replace(/[^a-zA-Z0-9.=\-]/g, '-').slice(0, 50);
    const data = await this.request<{ authorization_url?: string; reference?: string }>('/transaction/initialize', {
      method: 'POST',
      body: JSON.stringify({
        email: input.payerEmail,
        amount: input.amountCents,
        currency: input.currency.toUpperCase(),
        reference,
        callback_url: callbackUrl,
        metadata: {
          hauspro_payment_attempt: input.externalReference,
          hauspro_job_id: input.jobId,
          hauspro_payer_id: input.payerId,
        },
      }),
    });
    if (!data.authorization_url || !data.reference || data.reference !== reference) {
      throw new ServiceUnavailableException('Paystack returned an invalid checkout response');
    }
    return { providerReference: data.reference, checkoutUrl: data.authorization_url, mode: this.mode };
  }

  async createRefund(input: {
    transactionReference: string;
    amountCents: number;
    currency: string;
    nonce: string;
    reason: string;
  }): Promise<{ providerReference: string; status: string; amountCents: number; currency: string }> {
    if (this.mode === 'mock') {
      throw new ServiceUnavailableException('Paystack refunds are unavailable in mock mode');
    }
    if (!input.transactionReference || input.transactionReference.length > 100) {
      throw new ServiceUnavailableException('A verified Paystack transaction reference is required for refunds');
    }
    if (!Number.isSafeInteger(input.amountCents) || input.amountCents < 1) {
      throw new ServiceUnavailableException('Refund amount must be a positive integer in the currency minor unit');
    }
    if (input.currency.toUpperCase() !== 'ZAR') {
      throw new ServiceUnavailableException('Haus Pro Paystack refunds currently support ZAR only');
    }
    // Persist SUBMITTING before this call. Ambiguous timeouts are reconciled, never blindly retried.
    const data = await this.request<PaystackRefund>('/refund', {
      method: 'POST',
      body: JSON.stringify({
        transaction: input.transactionReference,
        amount: input.amountCents,
        currency: input.currency.toUpperCase(),
        customer_note: input.reason.slice(0, 500),
        merchant_note: `HausPro refund ${input.nonce}`.slice(0, 500),
      }),
    });
    const providerReference = data.id !== undefined && data.id !== null
      ? String(data.id)
      : String(data.refund_reference || '');
    const status = String(data.status || '').toLowerCase();
    const amountCents = Number(data.amount);
    const currency = String(data.currency || '').toUpperCase();
    if (!providerReference || !['pending', 'processing', 'processed', 'failed', 'needs-attention'].includes(status)) {
      throw new ServiceUnavailableException('Paystack returned an incomplete refund response; reconciliation is required');
    }
    if (!Number.isSafeInteger(amountCents) || amountCents !== input.amountCents || currency !== input.currency.toUpperCase()) {
      throw new ServiceUnavailableException('Paystack refund response amount/currency mismatch; finance reconciliation is required');
    }
    return { providerReference, status, amountCents, currency };
  }

  async listRefunds(transactionReference: string): Promise<PaystackRefund[]> {
    if (this.mode === 'mock' || !transactionReference) return [];
    const verified = await this.verifyTransaction(transactionReference);
    const transactionId = verified?.id;
    const selector = transactionId !== undefined ? String(transactionId) : transactionReference;
    const data = await this.request<PaystackRefund[]>(
      `/refund?transaction=${encodeURIComponent(selector)}&perPage=50&page=1`,
      { method: 'GET' },
    );
    return Array.isArray(data) ? data : [];
  }

  async verifyTransaction(reference: string): Promise<PaystackTransaction | null> {
    if (this.mode === 'mock') return null;
    try {
      const data = await this.request<PaystackTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`);
      return data;
    } catch (error) {
      if (error instanceof PaystackReferenceNotFoundError) return null;
      throw error;
    }
  }

  async listSouthAfricanBanks(): Promise<Array<{ name: string; code: string; enabled_for_verification?: boolean }>> {
    const data = await this.request<Array<{ name?: string; code?: string; enabled_for_verification?: boolean }>>(
      '/bank?currency=ZAR&enabled_for_verification=true&perPage=200',
      { method: 'GET' },
    );
    return (Array.isArray(data) ? data : [])
      .filter((bank) => Boolean(bank.name && bank.code))
      .map((bank) => ({ name: bank.name!, code: bank.code!, enabled_for_verification: bank.enabled_for_verification }));
  }

  async validateSouthAfricanAccount(input: {
    bankCode: string;
    accountNumber: string;
    accountName: string;
    accountType: 'personal' | 'business';
    documentType: 'identityNumber' | 'passportNumber' | 'businessRegistrationNumber';
    documentNumber: string;
  }): Promise<{
    verified: boolean;
    accountAcceptsCredits?: boolean;
    accountHolderMatch?: boolean;
    accountOpen?: boolean;
    verificationMessage?: string;
  }> {
    if (this.mode === 'mock') throw new ServiceUnavailableException('Paystack account validation is unavailable in mock mode');
    if (!/^\d{6,20}$/.test(input.accountNumber) || !/^\d{3,12}$/.test(input.bankCode)) {
      throw new ServiceUnavailableException('Valid South African bank and account details are required');
    }
    if (!input.accountName.trim() || !input.documentNumber.trim()) {
      throw new ServiceUnavailableException('Account holder and identity details are required for account validation');
    }
    const data = await this.request<{
      verified?: boolean;
      accountAcceptsCredits?: boolean;
      accountHolderMatch?: boolean;
      accountOpen?: boolean;
      verificationMessage?: string;
    }>('/bank/validate', {
      method: 'POST',
      body: JSON.stringify({
        bank_code: input.bankCode,
        country_code: 'ZA',
        account_number: input.accountNumber,
        account_name: input.accountName.trim(),
        account_type: input.accountType,
        document_type: input.documentType,
        document_number: input.documentNumber.trim(),
      }),
    });
    return {
      verified: data.verified === true && data.accountAcceptsCredits === true && data.accountOpen === true && data.accountHolderMatch === true,
      accountAcceptsCredits: data.accountAcceptsCredits,
      accountHolderMatch: data.accountHolderMatch,
      accountOpen: data.accountOpen,
      verificationMessage: data.verificationMessage,
    };
  }

  async createSouthAfricanTransferRecipient(input: {
    name: string;
    accountNumber: string;
    bankCode: string;
    description: string;
  }): Promise<{ recipientCode: string }> {
    if (this.mode === 'mock') throw new ServiceUnavailableException('Paystack transfer recipients are unavailable in mock mode');
    if (!input.name.trim() || !/^\d{6,20}$/.test(input.accountNumber) || !/^\d{3,12}$/.test(input.bankCode)) {
      throw new ServiceUnavailableException('Verified South African bank details are required to create a transfer recipient');
    }
    const data = await this.request<{ recipient_code?: string }>('/transferrecipient', {
      method: 'POST',
      body: JSON.stringify({
        type: 'basa',
        name: input.name.trim(),
        account_number: input.accountNumber,
        bank_code: input.bankCode,
        currency: 'ZAR',
        description: input.description.slice(0, 100),
      }),
    });
    if (!data.recipient_code) throw new ServiceUnavailableException('Paystack did not return a transfer recipient code');
    return { recipientCode: data.recipient_code };
  }

  transferReferenceForNonce(nonce: string): string {
    // Paystack references must be 16–50 chars and use lowercase letters, digits,
    // underscores or dashes. Hash the internal nonce to keep it stable and bounded.
    return `hp_${createHash('sha256').update(nonce).digest('hex').slice(0, 32)}`;
  }

  async initiateTransfer(input: {
    nonce: string;
    amountCents: number;
    currency: string;
    recipientCode: string;
    reason: string;
  }): Promise<{ providerReference: string; status: string }> {
    if (this.mode === 'mock') throw new ServiceUnavailableException('Paystack transfers are unavailable in mock mode');
    if (this.config.get<string>('PAYSTACK_PAYOUTS_ENABLED') !== 'true') {
      throw new ServiceUnavailableException('Paystack transfers are disabled until payout acceptance tests are approved');
    }
    if (this.mode === 'live' && this.config.get<string>('PAYSTACK_LIVE_PAYOUTS_ENABLED') !== 'true') {
      throw new ServiceUnavailableException('Live Paystack transfers are explicitly disabled');
    }
    if (!Number.isSafeInteger(input.amountCents) || input.amountCents < 1 || input.currency.toUpperCase() !== 'ZAR') {
      throw new ServiceUnavailableException('Paystack transfer amount must be a positive integer in ZAR minor units');
    }
    if (!input.recipientCode || input.recipientCode.length > 100) {
      throw new ServiceUnavailableException('A verified Paystack transfer recipient is required');
    }
    const reference = this.transferReferenceForNonce(input.nonce);
    const data = await this.request<{ reference?: string; status?: string }>('/transfer', {
      method: 'POST',
      body: JSON.stringify({
        source: 'balance',
        amount: input.amountCents,
        currency: 'ZAR',
        recipient: input.recipientCode,
        reference,
        reason: input.reason.slice(0, 100),
      }),
    });
    const status = String(data.status || '').toLowerCase();
    if (data.reference !== reference || !['pending', 'success', 'otp', 'failed', 'reversed'].includes(status)) {
      throw new ServiceUnavailableException('Paystack returned an incomplete transfer response; reconciliation is required');
    }
    return { providerReference: reference, status };
  }

  async verifyTransfer(reference: string): Promise<{ reference?: string; status?: string; amount?: number; currency?: string } | null> {
    if (this.mode === 'mock') return null;
    if (!reference || reference.length > 100) return null;
    try {
      return await this.request<{ reference?: string; status?: string; amount?: number; currency?: string }>(
        `/transfer/verify/${encodeURIComponent(reference)}`,
      );
    } catch (error) {
      if (error instanceof PaystackReferenceNotFoundError) return null;
      throw error;
    }
  }

  verifyWebhookSignature(rawBody: Buffer | undefined, signature: string | undefined): boolean {
    if (!rawBody || !signature) return false;
    let secret: string;
    try {
      secret = this.secretKey();
    } catch {
      return false;
    }
    const expected = createHmac('sha512', secret).update(rawBody).digest();
    let supplied: Buffer;
    try {
      if (!/^[a-f0-9]{128}$/i.test(signature)) return false;
      supplied = Buffer.from(signature, 'hex');
    } catch {
      return false;
    }
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  }
}

class PaystackReferenceNotFoundError extends Error {}
