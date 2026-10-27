import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Role, VerificationStatus } from '@prisma/client';
import { UploadsService } from '../uploads/uploads.service';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService, private readonly uploads: UploadsService) {}

  private async ensure(id: string) {
    const u = await this.prisma.user.findUnique({ where: { id }, select: { role: true } });
    if (u?.role !== Role.ADMIN) throw new ForbiddenException('Admin access required');
  }

  async dashboard(id: string) {
    await this.ensure(id);
    const [users, pros, clients, openJobs, pending, funded, disputes] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { role: Role.PRO } }),
      this.prisma.user.count({ where: { role: Role.CLIENT } }),
      this.prisma.job.count({ where: { status: 'OPEN' } }),
      this.prisma.verification.count({ where: { status: 'PENDING_REVIEW' } }),
      this.prisma.escrowTransaction.count({ where: { status: 'LOCKED' } }),
      this.prisma.dispute.count({ where: { status: 'OPEN' } }),
    ]);
    return { users, pros, clients, openJobs, pendingVerifications: pending, fundedEscrows: funded, openDisputes: disputes };
  }

  async users(id: string) {
    await this.ensure(id);
    return this.prisma.user.findMany({
      select: {
        id: true, email: true, username: true, role: true, createdAt: true,
        profile: { select: { fullName: true, verificationStatus: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async jobs(id: string) {
    await this.ensure(id);
    return this.prisma.job.findMany({
      include: {
        client: { select: { id: true, email: true, username: true } },
        quotes: true,
        escrow: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async verifications(id: string) {
    await this.ensure(id);
    const items = await this.prisma.verification.findMany({
      include: { user: { select: { id: true, email: true, username: true, profile: true } }, assets: true },
      orderBy: [{ status: 'asc' }, { submittedAt: 'asc' }], take: 200,
    });
    return Promise.all(items.map(async (item) => ({
      ...item,
      idAssetUrl: item.idAssetUrl ? await this.uploads.signedUrl(item.idAssetUrl) : null,
      selfieAssetUrl: item.selfieAssetUrl ? await this.uploads.signedUrl(item.selfieAssetUrl) : null,
      assets: await Promise.all(item.assets.map(async (asset) => ({ ...asset, url: await this.uploads.signedUrl(asset.url) }))),
    })));
  }

  async reconciliation(id: string) {
    await this.ensure(id);
    const tenMinutesAgo = new Date(Date.now() - 10 * 60_000);
    const [payouts, refunds, pendingPayments, unmatchedProviderEvents, ledgerGroups, unbalancedJournalsRaw] = await Promise.all([
      this.prisma.payoutTransfer.findMany({ where: { status: { in: ['NEEDS_REVIEW', 'FAILED', 'BLOCKED_CONFIG', 'PAUSED', 'SETTLED_REVIEW', 'REVERSED'] } }, select: { id: true, escrowId: true, jobId: true, proId: true, providerReference: true, amountCents: true, currency: true, status: true, failureReason: true, updatedAt: true }, orderBy: { updatedAt: 'asc' }, take: 100 }),
      this.prisma.refundTransfer.findMany({ where: { status: { in: ['NEEDS_REVIEW', 'FAILED', 'PAUSED'] } }, select: { id: true, disputeId: true, escrowId: true, jobId: true, providerReference: true, amountCents: true, currency: true, status: true, failureReason: true, updatedAt: true }, orderBy: { updatedAt: 'asc' }, take: 100 }),
      this.prisma.paymentIntent.findMany({ where: { provider: 'paystack', status: 'PROCESSING', updatedAt: { lt: tenMinutesAgo } }, select: { id: true, jobId: true, providerReference: true, amountCents: true, currency: true, status: true, updatedAt: true }, orderBy: { updatedAt: 'asc' }, take: 100 }),
      this.prisma.providerWebhookEvent.findMany({ where: { provider: 'stitch', status: 'IGNORED', eventType: { in: ['refund', 'disbursement'] } }, select: { id: true, eventId: true, eventType: true, status: true, payloadHash: true, createdAt: true, updatedAt: true }, orderBy: { createdAt: 'desc' }, take: 100 }),
      this.prisma.ledgerEntry.groupBy({ by: ['currency', 'direction'], _sum: { amountCents: true } }),
      this.prisma.$queryRaw<Array<{ journalId: string; currency: string; debits: bigint; credits: bigint }>>`
        SELECT "journalId", "currency",
          COALESCE(SUM(CASE WHEN "direction" = 'DEBIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "debits",
          COALESCE(SUM(CASE WHEN "direction" = 'CREDIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "credits"
        FROM "LedgerEntry"
        GROUP BY "journalId", "currency"
        HAVING SUM(CASE WHEN "direction" = 'DEBIT' THEN "amountCents" ELSE -"amountCents" END) <> 0
        ORDER BY MIN("createdAt") ASC
        LIMIT 100
      `,
    ]);
    const ledgerReconciliation: Record<string, { debits: number; credits: number; balanced: boolean }> = {};
    for (const group of ledgerGroups) {
      const bucket = ledgerReconciliation[group.currency] || (ledgerReconciliation[group.currency] = { debits: 0, credits: 0, balanced: false });
      if (group.direction === 'DEBIT') bucket.debits = group._sum.amountCents || 0;
      if (group.direction === 'CREDIT') bucket.credits = group._sum.amountCents || 0;
    }
    for (const bucket of Object.values(ledgerReconciliation)) bucket.balanced = bucket.debits === bucket.credits;
    const unbalancedJournals = unbalancedJournalsRaw.map((journal) => ({ ...journal, debits: Number(journal.debits), credits: Number(journal.credits), differenceCents: Number(journal.debits - journal.credits) }));
    return { generatedAt: new Date().toISOString(), counts: { payoutsNeedingReview: payouts.length, refundsNeedingReview: refunds.length, stalePayments: pendingPayments.length, unbalancedJournals: unbalancedJournals.length }, payouts, refunds, pendingPayments, unmatchedProviderEvents, ledgerReconciliation, unbalancedJournals };
  }

  async reports(id: string) {
    await this.ensure(id);
    return this.prisma.dispute.findMany({
      include: {
        job: true,
        openedBy: { select: { id: true, email: true, username: true } },
        resolvedBy: { select: { id: true, email: true, username: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }


  async ledger(actorId: string, jobId?: string, page = 0, pageSize = 50) {
    await this.ensure(actorId);
    const where = jobId ? { jobId } : {};
    const [items, total] = await Promise.all([
      this.prisma.ledgerEntry.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: page * pageSize, take: pageSize,
      }),
      this.prisma.ledgerEntry.count({ where }),
    ]);

    // The scheduled global snapshot avoids rescanning the entire ledger for every
    // admin request. A job-filtered view stays live, but aggregates in PostgreSQL
    // rather than allocating one JavaScript object per journal.
    const snapshot = jobId ? null : await this.prisma.ledgerReconciliationSnapshot.findUnique({ where: { id: 'global' } });
    let byCurrency: Record<string, { debits: number; credits: number; balanced: boolean }> = {};
    let unbalancedJournals: Array<{ journalId: string; currency: string; debits: number; credits: number; differenceCents: number }> = [];
    let reconciliationUpdatedAt: Date | null = snapshot?.updatedAt ?? null;

    if (snapshot) {
      byCurrency = snapshot.byCurrency as unknown as typeof byCurrency;
      unbalancedJournals = snapshot.unbalancedJournals as unknown as typeof unbalancedJournals;
    } else {
      const currencyRows = jobId
        ? await this.prisma.$queryRaw<Array<{ currency: string; debits: bigint; credits: bigint }>>`
            SELECT "currency",
              COALESCE(SUM(CASE WHEN "direction" = 'DEBIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "debits",
              COALESCE(SUM(CASE WHEN "direction" = 'CREDIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "credits"
            FROM "LedgerEntry" WHERE "jobId" = ${jobId}
            GROUP BY "currency" ORDER BY "currency" ASC
          `
        : await this.prisma.$queryRaw<Array<{ currency: string; debits: bigint; credits: bigint }>>`
            SELECT "currency",
              COALESCE(SUM(CASE WHEN "direction" = 'DEBIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "debits",
              COALESCE(SUM(CASE WHEN "direction" = 'CREDIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "credits"
            FROM "LedgerEntry"
            GROUP BY "currency" ORDER BY "currency" ASC
          `;
      const journalRows = jobId
        ? await this.prisma.$queryRaw<Array<{ journalId: string; currency: string; debits: bigint; credits: bigint }>>`
            SELECT "journalId", "currency",
              COALESCE(SUM(CASE WHEN "direction" = 'DEBIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "debits",
              COALESCE(SUM(CASE WHEN "direction" = 'CREDIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "credits"
            FROM "LedgerEntry" WHERE "jobId" = ${jobId}
            GROUP BY "journalId", "currency"
            HAVING COALESCE(SUM(CASE WHEN "direction" = 'DEBIT' THEN "amountCents" ELSE -"amountCents" END), 0) <> 0
            ORDER BY MIN("createdAt") ASC LIMIT 100
          `
        : await this.prisma.$queryRaw<Array<{ journalId: string; currency: string; debits: bigint; credits: bigint }>>`
            SELECT "journalId", "currency",
              COALESCE(SUM(CASE WHEN "direction" = 'DEBIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "debits",
              COALESCE(SUM(CASE WHEN "direction" = 'CREDIT' THEN "amountCents" ELSE 0 END), 0)::bigint AS "credits"
            FROM "LedgerEntry"
            GROUP BY "journalId", "currency"
            HAVING COALESCE(SUM(CASE WHEN "direction" = 'DEBIT' THEN "amountCents" ELSE -"amountCents" END), 0) <> 0
            ORDER BY MIN("createdAt") ASC LIMIT 100
          `;

      for (const row of currencyRows) {
        const debits = Number(row.debits);
        const credits = Number(row.credits);
        byCurrency[row.currency] = { debits, credits, balanced: debits === credits };
      }
      unbalancedJournals = journalRows.map((row) => {
        const debits = Number(row.debits);
        const credits = Number(row.credits);
        return { journalId: row.journalId, currency: row.currency, debits, credits, differenceCents: debits - credits };
      });
      reconciliationUpdatedAt = new Date();
    }

    return {
      items, page, pageSize, total, hasNextPage: (page + 1) * pageSize < total,
      reconciliation: byCurrency, unbalancedJournals, reconciliationUpdatedAt,
    };
  }

  async reviewVerification(actorId: string, id: string, status: VerificationStatus, reason?: string) {
    await this.ensure(actorId);
    const verification = await this.prisma.verification.findUnique({ where: { id } });
    if (!verification) throw new NotFoundException('Verification not found');

    // ✅ FIXED LINE
    if (status !== VerificationStatus.VERIFIED && status !== VerificationStatus.REJECTED)
      throw new BadRequestException('Review status must be VERIFIED or REJECTED');

    return this.prisma.$transaction(async tx => {
      const v = await tx.verification.update({
        where: { id },
        data: { status, reviewReason: reason || null, reviewedAt: new Date() },
      });
      await tx.profile.update({
        where: { userId: verification.userId },
        data: { verificationStatus: status },
      });
      const title = status === VerificationStatus.VERIFIED ? 'Verification approved' : 'Verification requires attention';
      const body = reason || (status === VerificationStatus.VERIFIED
        ? 'Your professional verification is approved.'
        : 'Your verification was rejected. Please review the feedback and resubmit.');
      const notification = await tx.notification.create({
        data: { userId: verification.userId, type: 'VERIFICATION_REVIEW', title, body, data: { verificationId: id, status } },
      });
      const [user, preferences, devices, verificationRecord] = await Promise.all([
        tx.user.findUnique({ where: { id: verification.userId }, select: { email: true, phone: true } }),
        tx.notificationPreference.findUnique({ where: { userId: verification.userId } }),
        tx.pushDeviceToken.findMany({ where: { userId: verification.userId }, select: { token: true } }),
        tx.verification.findUnique({ where: { userId: verification.userId }, select: { phoneVerified: true } }),
      ]);
      const outbox: any[] = [];
      if (preferences?.pushEnabled !== false) for (const device of devices) outbox.push({
        userId: verification.userId, channel: 'PUSH', destination: device.token, template: 'notification',
        payload: { title, body, data: { notificationId: notification.id, type: notification.type } },
      });
      if (preferences?.emailEnabled !== false && user?.email) outbox.push({
        userId: verification.userId, channel: 'EMAIL', destination: user.email, template: 'notification',
        payload: { subject: title, html: `<p>${body.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`, text: body },
      });
      if (preferences?.smsEnabled && verificationRecord?.phoneVerified && user?.phone) outbox.push({
        userId: verification.userId, channel: 'SMS', destination: user.phone, template: 'notification', payload: { message: `${title}: ${body}` },
      });
      if (outbox.length) await tx.notificationOutbox.createMany({ data: outbox });
      return v;
    });
  }

  async markDisputeUnderReview(actorId: string, id: string, note: string) {
    await this.ensure(actorId);
    const dispute = await this.prisma.dispute.findUnique({ where: { id } });
    if (!dispute) throw new NotFoundException('Dispute not found');
    if (dispute.status !== 'OPEN') throw new BadRequestException('Only open disputes can be moved into review');
    return this.prisma.$transaction(async tx => {
      const changed = await tx.dispute.updateMany({
        where: { id, status: 'OPEN' },
        data: { status: 'UNDER_REVIEW', reviewNote: note.trim() },
      });
      if (changed.count !== 1) throw new BadRequestException('Dispute status changed; refresh before reviewing');
      await tx.auditEvent.create({ data: {
        userId: actorId,
        action: 'DISPUTE_MARKED_UNDER_REVIEW',
        resourceType: 'Dispute',
        resourceId: id,
        metadata: { note: note.trim() },
      } });
      return tx.dispute.findUnique({ where: { id }, include: { job: true } });
    });
  }

  async setUserRole(actorId: string, targetId: string, role: Role) {
    await this.ensure(actorId);
    if (targetId === actorId && role !== Role.ADMIN)
      throw new BadRequestException('Admin cannot remove their own admin role');
    const target = await this.prisma.user.findUnique({ where: { id: targetId }, select: { id: true, role: true } });
    if (!target) throw new NotFoundException('User not found');
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: targetId }, data: { role },
        select: { id: true, email: true, username: true, role: true, createdAt: true, profile: { select: { fullName: true, verificationStatus: true } } },
      });
      await tx.auditEvent.create({
        data: { userId: actorId, action: 'USER_ROLE_CHANGED', resourceType: 'User', resourceId: targetId, metadata: { previousRole: target.role, newRole: role } },
      });
      return user;
    });
  }

  /**
   * Aggregate operational and financial KPIs for the admin dashboard.
   * The response intentionally contains aggregates only—never user-level PII.
   */
  async analytics(actorId: string, requestedDays = 30) {
    await this.ensure(actorId);
    const days = Number.isSafeInteger(requestedDays) ? Math.min(Math.max(requestedDays, 7), 90) : 30;
    const periodStart = new Date();
    periodStart.setUTCHours(0, 0, 0, 0);
    periodStart.setUTCDate(periodStart.getUTCDate() - days + 1);
    const [daily, usersByRole, jobsByStatus, paymentsByStatus, escrowsByStatus, disputesByStatus, volumeByCurrency] = await Promise.all([
      this.prisma.$queryRaw<Array<{ day: Date; users: bigint; jobs: bigint; paidPayments: bigint }>>`
        WITH calendar AS (
          SELECT generate_series(
            CURRENT_DATE - (${days}::int - 1),
            CURRENT_DATE,
            interval '1 day'
          )::date AS day
        ), user_daily AS (
          SELECT date_trunc('day', "createdAt")::date AS day, COUNT(*)::bigint AS total
          FROM "User" WHERE "createdAt" >= CURRENT_DATE - (${days}::int - 1) GROUP BY 1
        ), job_daily AS (
          SELECT date_trunc('day', "createdAt")::date AS day, COUNT(*)::bigint AS total
          FROM "Job" WHERE "createdAt" >= CURRENT_DATE - (${days}::int - 1) GROUP BY 1
        ), payment_daily AS (
          SELECT date_trunc('day', "updatedAt")::date AS day, COUNT(*)::bigint AS total
          FROM "PaymentIntent"
          WHERE "status" = 'PAID' AND "updatedAt" >= CURRENT_DATE - (${days}::int - 1)
          GROUP BY 1
        )
        SELECT calendar.day,
          COALESCE(user_daily.total, 0)::bigint AS users,
          COALESCE(job_daily.total, 0)::bigint AS jobs,
          COALESCE(payment_daily.total, 0)::bigint AS "paidPayments"
        FROM calendar
        LEFT JOIN user_daily USING (day)
        LEFT JOIN job_daily USING (day)
        LEFT JOIN payment_daily USING (day)
        ORDER BY calendar.day ASC
      `,
      this.prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
      this.prisma.job.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.paymentIntent.groupBy({ by: ['status'], _count: { _all: true }, _sum: { amountCents: true } }),
      this.prisma.escrowTransaction.groupBy({ by: ['status'], _count: { _all: true }, _sum: { amountCents: true } }),
      this.prisma.dispute.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.paymentIntent.groupBy({ by: ['currency'], where: { status: 'PAID', updatedAt: { gte: periodStart } }, _count: { _all: true }, _sum: { amountCents: true } }),
    ]);
    const totalUsers = usersByRole.reduce((sum, row) => sum + row._count._all, 0);
    const totalJobs = jobsByStatus.reduce((sum, row) => sum + row._count._all, 0);
    return {
      generatedAt: new Date().toISOString(),
      periodDays: days,
      summary: {
        totalUsers,
        totalJobs,
        paidPayments: daily.reduce((sum, row) => sum + Number(row.paidPayments), 0),
        pendingVerifications: await this.prisma.verification.count({ where: { status: 'PENDING_REVIEW' } }),
        openDisputes: await this.prisma.dispute.count({ where: { status: 'OPEN' } }),
      },
      trends: daily.map((row) => ({
        date: row.day.toISOString().slice(0, 10),
        newUsers: Number(row.users),
        newJobs: Number(row.jobs),
        paidPayments: Number(row.paidPayments),
      })),
      usersByRole: usersByRole.map((row) => ({ role: row.role, count: row._count._all })),
      jobsByStatus: jobsByStatus.map((row) => ({ status: row.status, count: row._count._all })),
      paymentsByStatus: paymentsByStatus.map((row) => ({ status: row.status, count: row._count._all })),
      escrowsByStatus: escrowsByStatus.map((row) => ({ status: row.status, count: row._count._all })),
      disputesByStatus: disputesByStatus.map((row) => ({ status: row.status, count: row._count._all })),
      paidVolumeByCurrency: volumeByCurrency.map((row) => ({ currency: row.currency, count: row._count._all, amountCents: row._sum.amountCents ?? 0 })),
    };
  }

}
