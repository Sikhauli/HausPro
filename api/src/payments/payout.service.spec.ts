import { PayoutService } from './payout.service';

describe('PayoutService release guard', () => {
  it('does not query or release escrow while Stitch payouts are disabled', async () => {
    const prisma = { escrowTransaction: { findMany: jest.fn() } } as any;
    const config = { get: (key: string, fallback?: string) => key === 'STITCH_MODE' ? 'mock' : key === 'STITCH_PAYOUTS_ENABLED' ? 'false' : fallback } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, config, {} as any);
    await service.scheduleEligiblePayouts();
    expect(prisma.escrowTransaction.findMany).not.toHaveBeenCalled();
  });
  it('does not submit queued transfers when payout mode is manual', async () => {
    const prisma = { payoutTransfer: { findMany: jest.fn(), updateMany: jest.fn() } } as any;
    const config = { get: (key: string, fallback?: string) =>
      key === 'PROVIDER_PAYOUTS_MODE' ? 'manual' :
      key === 'STITCH_MODE' ? 'real' :
      key === 'STITCH_PAYOUTS_ENABLED' ? 'true' : fallback,
    } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, config, {} as any);

    await service.processQueuedPayouts();

    expect(prisma.payoutTransfer.findMany).not.toHaveBeenCalled();
    expect(prisma.payoutTransfer.updateMany).not.toHaveBeenCalled();
  });

});


describe('PayoutService ambiguous provider submission recovery', () => {
  const config = { get: (key: string, fallback?: string) =>
    key === 'STITCH_MODE' ? 'real' :
    key === 'STITCH_PAYOUTS_ENABLED' ? 'true' : key === 'PROVIDER_PAYOUTS_MODE' ? 'automatic' : fallback,
  } as any;

  it('does not automatically requeue a stale SUBMITTING transfer', async () => {
    const updateMany = jest.fn();
    const prisma = {
      payoutTransfer: { updateMany, findMany: jest.fn().mockResolvedValue([]) },
    } as any;
    const service = new PayoutService(prisma, {} as any, {} as any, config, {} as any);

    await service.processQueuedPayouts();

    expect(updateMany).not.toHaveBeenCalled();
    expect(prisma.payoutTransfer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ status: 'QUEUED' }) }),
    );
  });

  it('quarantines an unresolved stale submission instead of retrying a possible payout', async () => {
    const transfer = {
      id: 'transfer-1',
      nonce: 'hauspro-stable-nonce',
      status: 'SUBMITTING',
    };
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const prisma = {
      payoutTransfer: {
        findMany: jest.fn().mockResolvedValue([transfer]),
        updateMany,
      },
    } as any;
    const stitch = { getDisbursementByNonce: jest.fn().mockResolvedValue(null) } as any;
    const service = new PayoutService(prisma, {} as any, stitch, config, {} as any);

    await service.reconcileSubmittedPayouts();

    expect(stitch.getDisbursementByNonce).toHaveBeenCalledWith(transfer.nonce);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: transfer.id, status: 'SUBMITTING' }),
      data: expect.objectContaining({
        status: 'NEEDS_REVIEW',
        failureReason: expect.stringContaining('Do not resubmit'),
      }),
    }));
  });
});


describe('PayoutService ambiguous refund submission recovery', () => {
  it('quarantines a stale refund submission when provider lookup is inconclusive', async () => {
    const refund = { id: 'refund-1', nonce: 'hauspro-refund-stable-nonce', status: 'SUBMITTING' };
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const prisma = { refundTransfer: { findMany: jest.fn().mockResolvedValue([refund]), updateMany } } as any;
    const stitch = { getRefundByNonce: jest.fn().mockResolvedValue(null) } as any;
    const config = { get: (key: string, fallback?: string) =>
      key === 'STITCH_MODE' ? 'real' : fallback,
    } as any;
    const service = new PayoutService(prisma, {} as any, stitch, config, {} as any);

    await service.reconcileSubmittedRefunds();

    expect(stitch.getRefundByNonce).toHaveBeenCalledWith(refund.nonce);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: refund.id, status: 'SUBMITTING' }),
      data: expect.objectContaining({
        status: 'NEEDS_REVIEW',
        failureReason: expect.stringContaining('Do not resubmit'),
      }),
    }));
  });
});


describe('PayoutService webhook event integrity', () => {
  it('rejects reuse of a processed provider event ID with a different payload hash', async () => {
    const auditCreate = jest.fn().mockResolvedValue({});
    const prisma = {
      providerWebhookEvent: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'event-record-1',
          provider: 'stitch',
          eventId: 'svix-event-1',
          eventType: 'disbursement',
          payloadHash: 'a'.repeat(64),
          status: 'PROCESSED',
          updatedAt: new Date(),
        }),
      },
      auditEvent: { create: auditCreate },
    } as any;
    const service = new PayoutService(
      prisma, {} as any, {} as any,
      { get: (_key: string, fallback?: string) => fallback } as any,
      {} as any,
    );

    await expect(service.handleVerifiedStitchWebhook({
      eventId: 'svix-event-1',
      eventType: 'disbursement',
      payloadHash: 'b'.repeat(64),
      providerReference: 'provider-transfer-1',
      status: 'DisbursementCompleted',
    })).rejects.toThrow(/different payload/);

    expect(auditCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'STITCH_WEBHOOK_EVENT_ID_PAYLOAD_MISMATCH',
        resourceId: 'svix-event-1',
      }),
    }));
  });
});
