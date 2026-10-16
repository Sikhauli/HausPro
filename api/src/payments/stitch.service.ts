import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';

type StitchGraphqlEnvelope<T> = { data?: T; errors?: Array<{ message?: string }> };
type StitchToken = { access_token: string; expires_in: number; token_type: string };

@Injectable()
export class StitchService {
  private readonly logger = new Logger(StitchService.name);
  private cachedToken: { token: string; expiresAt: number; scopes: string } | null = null;

  constructor(private readonly config: ConfigService) {}

  private get realEnabled() {
    return this.config.get<string>('STITCH_MODE', 'mock') === 'real';
  }

  private async token(scopes: string): Promise<string> {
    const clientId = this.config.get<string>('STITCH_CLIENT_ID');
    const clientSecret = this.config.get<string>('STITCH_CLIENT_SECRET');
    if (!clientId || !clientSecret) throw new ServiceUnavailableException('Stitch client credentials are not configured');
    if (this.cachedToken && this.cachedToken.scopes === scopes && this.cachedToken.expiresAt > Date.now() + 60_000) {
      return this.cachedToken.token;
    }
    const body = new URLSearchParams({
      grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret,
      audience: 'https://secure.stitch.money/connect/token', scope: scopes,
    });
    const response = await fetch('https://secure.stitch.money/connect/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body,
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new ServiceUnavailableException(`Stitch token request failed (${response.status})`);
    const result = await response.json() as StitchToken;
    if (!result.access_token || !Number.isFinite(result.expires_in)) throw new ServiceUnavailableException('Stitch returned an invalid token response');
    this.cachedToken = { token: result.access_token, expiresAt: Date.now() + result.expires_in * 1000, scopes };
    return result.access_token;
  }

  private async graphql<T>(scopes: string, query: string, variables: Record<string, unknown>): Promise<T> {
    const token = await this.token(scopes);
    const response = await fetch('https://api.stitch.money/graphql', {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(15_000),
    });
    const result = await response.json() as StitchGraphqlEnvelope<T>;
    if (!response.ok || result.errors?.length || !result.data) {
      this.logger.error(`Stitch GraphQL request failed httpStatus=${response.status} graphqlErrors=${result.errors?.length || 0}`);
      throw new ServiceUnavailableException('Stitch API request failed; the financial operation remains pending reconciliation');
    }
    return result.data;
  }

  private quantity(amountCents: number): string {
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new Error('Amount must be positive integer minor units');
    return `${Math.floor(amountCents / 100)}.${String(amountCents % 100).padStart(2, '0')}`;
  }

  async createCheckout(input: { paymentIntentId: string; externalReference?: string; amountCents: number; currency: string; payerId?: string; payerEmail?: string; payerPhone?: string }) {
    if (!this.realEnabled) return { providerReference: `mock_${randomUUID()}`, checkoutUrl: `https://example.invalid/haus/mock-payment/${input.paymentIntentId}`, mode: 'mock' as const };
    if (input.currency.toUpperCase() !== 'ZAR') throw new ServiceUnavailableException('This Stitch Pay By Bank integration currently supports ZAR only');
    if (!Number.isSafeInteger(input.amountCents) || input.amountCents < 100) throw new ServiceUnavailableException('Stitch Pay By Bank requires a payment of at least ZAR 1.00');
    const redirectUri = this.config.get<string>('STITCH_REDIRECT_URI');
    if (!redirectUri) throw new ServiceUnavailableException('STITCH_REDIRECT_URI must be configured and allowlisted in Stitch');
    const parsedRedirect = new URL(redirectUri);
    if (this.config.get<string>('NODE_ENV') === 'production' && parsedRedirect.protocol !== 'https:') {
      throw new ServiceUnavailableException('Production Stitch redirect URI must use HTTPS');
    }
    const query = `mutation CreatePaymentRequest($amount: MoneyInput!, $payerReference: String!, $beneficiaryReference: String!, $externalReference: String!, $merchantId: String, $expireAt: Date, $payerInformation: PayerInformationInput) { clientPaymentInitiationRequestCreate(input: { amount: $amount, payerReference: $payerReference, beneficiaryReference: $beneficiaryReference, externalReference: $externalReference, merchantId: $merchantId, expireAt: $expireAt, payerInformation: $payerInformation }) { paymentInitiationRequest { id url } } }`;
    const data = await this.graphql<{ clientPaymentInitiationRequestCreate?: { paymentInitiationRequest?: { id: string; url: string } } }>(
      'client_paymentrequest', query, {
        amount: { quantity: this.quantity(input.amountCents), currency: 'ZAR' },
        payerReference: `HAUS-${input.paymentIntentId.replace(/-/g, '').slice(0, 7)}`.slice(0, 12),
        beneficiaryReference: `HausPro-${input.paymentIntentId.replace(/-/g, '').slice(0, 12)}`.slice(0, 20),
        externalReference: input.externalReference || input.paymentIntentId,
        merchantId: this.config.get<string>('STITCH_MERCHANT_ID') || null,
        expireAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        payerInformation: { payerId: input.payerId || input.paymentIntentId, ...(input.payerEmail ? { email: input.payerEmail } : {}), ...(input.payerPhone ? { mobileNumber: input.payerPhone } : {}) },
      },
    );
    const request = data.clientPaymentInitiationRequestCreate?.paymentInitiationRequest;
    if (!request?.id || !request.url) throw new ServiceUnavailableException('Stitch did not return a payment request URL');
    const url = new URL(request.url);
    url.searchParams.set('redirect_uri', redirectUri);
    return { providerReference: request.id, checkoutUrl: url.toString(), mode: 'real' as const };
  }

  async createDisbursement(input: {
    nonce: string; amountCents: number; currency: string; accountHolder: string;
    accountNumber: string; bankId: string; accountType?: string; phoneNumber?: string; email?: string;
  }) {
    if (!this.realEnabled || this.config.get<string>('STITCH_PAYOUTS_ENABLED') !== 'true') {
      throw new ServiceUnavailableException('Stitch payouts are disabled; configure and sandbox-test them before enabling');
    }
    if (input.currency.toUpperCase() !== 'ZAR') throw new ServiceUnavailableException('Stitch disbursements currently support ZAR only');
    if (!Number.isSafeInteger(input.amountCents) || input.amountCents < 100) throw new ServiceUnavailableException('Stitch disbursements require at least ZAR 1.00');
    const query = `mutation CreateDisbursement($amount: MoneyInput!, $type: DisbursementType!, $nonce: String!, $externalReference: String, $beneficiaryReference: String!, $name: String!, $accountNumber: String!, $accountType: AccountType, $bankId: DisbursementBankBeneficiaryBankId!, $payeeInformation: DisbursementCreateRecipientAccountHolderDetailsInput!) { clientDisbursementCreate(input: { amount: $amount, nonce: $nonce, externalReference: $externalReference, bankBeneficiary: { name: $name, bankId: $bankId, accountNumber: $accountNumber, accountType: $accountType }, disbursementType: $type, beneficiaryReference: $beneficiaryReference, recipientAccountHolder: $payeeInformation }) { disbursement { id status { __typename ... on DisbursementPending { date } ... on DisbursementSubmitted { date } ... on DisbursementCompleted { date } ... on DisbursementError { date disbursementErrorReason } ... on DisbursementPaused { date disbursementPausedReason } ... on DisbursementReversed { date disbursementReversedReason } } } } }`;
    const data = await this.graphql<{ clientDisbursementCreate?: { disbursement?: { id: string; status?: { __typename?: string } } } }>(
      'client_disbursement', query, {
        amount: { quantity: this.quantity(input.amountCents), currency: 'ZAR' },
        type: 'DEFAULT', nonce: input.nonce, externalReference: input.nonce,
        beneficiaryReference: `HausPro-${input.nonce.replace(/-/g, '').slice(0, 12)}`.slice(0, 20),
        name: input.accountHolder.slice(0, 70), accountNumber: input.accountNumber,
        accountType: input.accountType || 'current', bankId: input.bankId,
        payeeInformation: { payeeId: input.nonce, name: input.accountHolder.slice(0, 70), ...(input.phoneNumber ? { phoneNumber: input.phoneNumber } : {}), ...(input.email ? { email: input.email } : {}) },
      },
    );
    const disbursement = data.clientDisbursementCreate?.disbursement;
    if (!disbursement?.id) throw new ServiceUnavailableException('Stitch did not return a disbursement ID');
    return { providerReference: disbursement.id, status: disbursement.status?.__typename || 'DisbursementPending' };
  }

  async getPaymentRequestByExternalReference(externalReference: string): Promise<{ providerReference: string; checkoutUrl?: string; status: string; amountCents?: number; currency?: string } | null> {
    const query = `query GetPaymentRequestByExternalReference($externalReference: String!) { client { paymentInitiationRequests(filter: { externalReference: { eq: $externalReference } }) { edges { node { ... on PaymentInitiationRequest { id externalReference url amount { quantity currency } state { __typename ... on PaymentInitiationRequestCompleted { amount { quantity currency } } } } } } } } }`;
    const data = await this.graphql<any>('client_paymentrequest', query, { externalReference });
    const node = data.client?.paymentInitiationRequests?.edges?.[0]?.node;
    if (!node?.id) return null;
    const state = node.state?.__typename || 'PaymentInitiationRequestPending';
    const quantity = node.state?.amount?.quantity ?? node.amount?.quantity;
    const numeric = Number(quantity);
    return { providerReference: node.id, checkoutUrl: node.url, status: state, ...(Number.isFinite(numeric) && numeric > 0 ? { amountCents: Math.round(numeric * 100) } : {}), currency: node.state?.amount?.currency || node.amount?.currency };
  }

  async getDisbursementByNonce(nonce: string): Promise<{ providerReference: string; status: string } | null> {
    const query = `query GetDisbursementStatusByNonce($nonce: String!) { client { disbursements(filter: { nonce: { eq: $nonce } }) { edges { node { ... on Disbursement { id nonce status { ... on DisbursementPending { __typename } ... on DisbursementSubmitted { __typename } ... on DisbursementCompleted { __typename } ... on DisbursementError { __typename disbursementErrorReason } ... on DisbursementPaused { __typename disbursementPausedReason } ... on DisbursementReversed { __typename disbursementReversedReason } } } } } } } }`;
    const data = await this.graphql<any>('client_disbursement', query, { nonce });
    const node = data.client?.disbursements?.edges?.[0]?.node;
    return node?.id ? { providerReference: node.id, status: node.status?.__typename || 'DisbursementPending' } : null;
  }

  async getRefundByNonce(nonce: string): Promise<{ providerReference: string; status: string } | null> {
    const query = `query GetRefundStatusByNonce($nonce: String!) { client { refunds(filter: { nonce: { eq: $nonce } }) { edges { node { ... on Refund { id nonce status { ... on RefundPending { __typename } ... on RefundSubmitted { __typename } ... on RefundCompleted { __typename } ... on RefundError { __typename reason } ... on RefundPaused { __typename reason } } } } } } } }`;
    const data = await this.graphql<any>('client_refund', query, { nonce });
    const node = data.client?.refunds?.edges?.[0]?.node;
    return node?.id ? { providerReference: node.id, status: node.status?.__typename || 'RefundPending' } : null;
  }

  async createRefund(input: { paymentRequestId: string; amountCents: number; currency: string; nonce: string; reason: string }) {
    if (!this.realEnabled) throw new ServiceUnavailableException('Refunds require the real Stitch provider and a completed payment');
    if (input.currency.toUpperCase() !== 'ZAR') throw new ServiceUnavailableException('This Stitch refund integration currently supports ZAR only');
    if (!Number.isSafeInteger(input.amountCents) || input.amountCents < 100) throw new ServiceUnavailableException('Stitch refunds require at least ZAR 1.00');
    const query = `mutation CreateRefund($amount: MoneyInput!, $reason: RefundReason!, $nonce: String!, $clearingType: ClearingType!, $beneficiaryReference: String!, $paymentRequestId: ID!, $externalReference: String) { clientRefundInitiate(input: { amount: $amount, reason: $reason, nonce: $nonce, clearingType: $clearingType, beneficiaryReference: $beneficiaryReference, paymentRequestId: $paymentRequestId, externalReference: $externalReference }) { refund { id status { __typename } } } }`;
    const allowedReasons = new Set(['duplicate', 'fraudulent', 'requested_by_user', 'cancelled_payment', 'goods_or_services_not_provided', 'goods_returned', 'order_cancelled']);
    const reason = allowedReasons.has(input.reason) ? input.reason : 'requested_by_user';
    const data = await this.graphql<any>('client_refund', query, {
      amount: { quantity: this.quantity(input.amountCents), currency: 'ZAR' }, reason, nonce: input.nonce, clearingType: 'DEFAULT',
      beneficiaryReference: 'HausPro refund', paymentRequestId: input.paymentRequestId, externalReference: input.nonce,
    });
    const refund = data.clientRefundInitiate?.refund;
    if (!refund?.id) throw new ServiceUnavailableException('Stitch did not return a refund ID');
    return { providerReference: refund.id, status: refund.status?.__typename || 'RefundPending' };
  }
}
