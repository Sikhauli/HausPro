import { BadRequestException, ConflictException, Controller, ForbiddenException, Headers, HttpCode, Post, Req, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { createHmac } from 'crypto';
import { PaymentsService } from './payments.service';
import { PaystackService } from './paystack.service';
import { PayoutService } from './payout.service';

type PaystackWebhook = {
  event?: string;
  data?: {
    reference?: string;
    status?: string;
    amount?: number;
    currency?: string;
    id?: number | string;
    refund_reference?: string | null;
    transaction_reference?: string;
    transaction?: { reference?: string } | number | string;
    reason?: string;
  };
};

@Controller('payments/webhooks')
export class PaymentsWebhookController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly paystack: PaystackService,
    private readonly config: ConfigService,
    private readonly payouts: PayoutService,
  ) {}

  @Post('paystack')
  @HttpCode(200)
  async receive(
    @Req() request: RawBodyRequest<Request>,
    @Headers('x-paystack-signature') signature?: string,
  ) {
    const rawBody = request.rawBody;
    if (!rawBody || !this.paystack.verifyWebhookSignature(rawBody, signature)) {
      throw new ForbiddenException('Invalid Paystack webhook signature');
    }

    let payload: PaystackWebhook;
    try {
      payload = JSON.parse(rawBody.toString('utf8')) as PaystackWebhook;
    } catch {
      throw new BadRequestException('Invalid Paystack webhook JSON');
    }
    const eventType = String(payload.event || '');
    if (!eventType) throw new BadRequestException('Paystack webhook is missing an event type');

    const refundEvents: Record<string, string> = {
      'refund.pending': 'pending',
      'refund.processing': 'processing',
      'refund.processed': 'processed',
      'refund.failed': 'failed',
      'refund.needs-attention': 'needs-attention',
    };
    if (refundEvents[eventType]) {
      const transactionReference = String(payload.data?.transaction_reference ||
        (typeof payload.data?.transaction === 'object' ? payload.data.transaction?.reference : '') || '');
      const refundReference = payload.data?.refund_reference || payload.data?.id;
      if (!transactionReference && !refundReference) {
        throw new BadRequestException('Paystack refund webhook is missing transaction or refund reference');
      }
      return this.payouts.handleProviderRefund({
        ...(refundReference !== undefined && refundReference !== null ? { providerReference: String(refundReference) } : {}),
        ...(transactionReference ? { transactionReference } : {}),
        status: refundEvents[eventType],
        reason: payload.data?.reason,
        amountCents: payload.data?.amount === undefined ? undefined : Number(payload.data.amount),
        currency: payload.data?.currency,
      });
    }

    if (['transfer.success', 'transfer.failed', 'transfer.reversed'].includes(eventType)) {
      const reference = String(payload.data?.reference || '');
      if (!reference || reference.length > 100) throw new BadRequestException('Paystack transfer webhook is missing a reference');
      const status = eventType === 'transfer.success' ? 'DisbursementCompleted'
        : eventType === 'transfer.reversed' ? 'DisbursementReversed' : 'DisbursementError';
      return this.payouts.handleProviderDisbursement({
        provider: 'paystack', providerReference: reference, status, reason: payload.data?.reason,
        amountCents: payload.data?.amount === undefined ? undefined : Number(payload.data.amount),
        currency: payload.data?.currency,
      });
    }

    if (!['charge.success', 'charge.failed'].includes(eventType)) {
      // Acknowledge unrelated events; they do not alter payment state.
      return { received: true, ignored: true, event: eventType };
    }

    const reference = String(payload.data?.reference || '');
    if (!reference || reference.length > 100) {
      throw new BadRequestException('Paystack charge webhook is missing a transaction reference');
    }

    let status = eventType === 'charge.success' ? 'success' : 'failed';
    let amount = payload.data?.amount;
    let currency = payload.data?.currency;
    if (eventType === 'charge.success') {
      // Never fulfill based on a webhook alone. Verify the transaction directly
      // with Paystack and compare its immutable reference, amount, and currency.
      const verified = await this.paystack.verifyTransaction(reference);
      if (!verified) throw new ServiceUnavailableException('Paystack transaction could not yet be verified');
      if (
        verified.reference !== reference ||
        String(verified.status).toLowerCase() !== 'success' ||
        !Number.isSafeInteger(verified.amount) ||
        !currency ||
        !amount ||
        verified.amount !== amount ||
        String(verified.currency).toUpperCase() !== String(currency).toUpperCase()
      ) {
        throw new ConflictException('Paystack webhook does not match the verified transaction');
      }
      amount = verified.amount;
      currency = verified.currency;
      status = String(verified.status).toLowerCase();
    }

    const canonical = {
      eventId: `${eventType}_${reference}`,
      type: eventType === 'charge.success' ? 'payment.succeeded' : 'payment.failed',
      data: {
        externalReference: reference,
        providerReference: reference,
        ...(Number.isSafeInteger(amount) && (amount as number) > 0 ? { amountCents: amount } : {}),
        ...(currency ? { currency: String(currency).toUpperCase() } : {}),
        status,
      },
    };
    const canonicalBody = Buffer.from(JSON.stringify(canonical));
    // The public signature has already been validated against Paystack's secret
    // and raw body. This internal signature keeps the payment state machine's
    // trusted-event entry point narrow and consistent with reconciliation.
    const internalSecret = this.config.get<string>('PAYMENT_WEBHOOK_SECRET');
    if (!internalSecret || internalSecret.length < 32) {
      throw new ServiceUnavailableException('Internal payment event signing is not configured');
    }
    const internalSignature = createHmac('sha256', internalSecret).update(canonicalBody).digest('hex');
    return this.payments.handleProviderWebhook(canonicalBody, internalSignature);
  }
}
