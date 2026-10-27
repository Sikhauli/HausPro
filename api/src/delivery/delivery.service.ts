import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DistributedCron } from '../common/scheduler/distributed-cron.decorator';
import { randomInt } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DeliveryService {
  private readonly logger = new Logger(DeliveryService.name);
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  generateOtp() { return String(randomInt(100000, 1_000_000)); }

  async sendSms(to: string, message: string) {
    const sid = this.config.get<string>('TWILIO_ACCOUNT_SID');
    const token = this.config.get<string>('TWILIO_AUTH_TOKEN');
    const from = this.config.get<string>('TWILIO_FROM');
    if (!sid || !token || !from) {
      if (['development', 'test'].includes(this.config.get<string>('NODE_ENV') || '')) { this.logger.warn(`SMS provider not configured; development delivery suppressed to ${to.slice(-4)}`); return { delivered: false, development: true }; }
      throw new ServiceUnavailableException('SMS delivery provider is not configured');
    }
    const body = new URLSearchParams({ To: to, From: from, Body: message });
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST', headers: { authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`, 'content-type': 'application/x-www-form-urlencoded' },
      body, signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) { this.logger.error(`SMS provider returned HTTP ${response.status}`); throw new ServiceUnavailableException('SMS could not be delivered'); }
    return { delivered: true };
  }

  async sendEmail(to: string, subject: string, html: string, text: string) {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('EMAIL_FROM');
    if (!apiKey || !from) {
      if (['development', 'test'].includes(this.config.get<string>('NODE_ENV') || '')) { this.logger.warn('Email provider not configured; development delivery suppressed'); return { delivered: false, development: true }; }
      throw new ServiceUnavailableException('Email delivery provider is not configured');
    }
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, html, text }), signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) { this.logger.error(`Email provider returned HTTP ${response.status}`); throw new ServiceUnavailableException('Email could not be delivered'); }
    return { delivered: true };
  }

  async sendPush(token: string, title: string, body: string, data?: Record<string, unknown>) {
    if (!/^ExponentPushToken\[.+\]$/.test(token) && !/^ExpoPushToken\[.+\]$/.test(token)) return { delivered: false, invalidToken: true };
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ to: token, title, body, data, sound: 'default', priority: 'high' }), signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new ServiceUnavailableException('Push notification could not be delivered');
    const result = await response.json() as { data?: { status?: string; details?: { error?: string } } | Array<{ status?: string; details?: { error?: string } }> };
    const ticket = Array.isArray(result.data) ? result.data[0] : result.data;
    if (ticket?.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') return { delivered: false, invalidToken: true };
    if (ticket?.status === 'error') throw new ServiceUnavailableException(`Push delivery failed: ${ticket.details?.error || 'provider error'}`);
    return { delivered: true };
  }

  async registerPushToken(userId: string, token: string, platform: string) {
    if (!/^Expo(nent)?PushToken\[.+\]$/.test(token)) throw new ServiceUnavailableException('Invalid Expo push token');
    if (!['ios', 'android'].includes(platform)) throw new ServiceUnavailableException('Platform must be ios or android');
    return this.prisma.pushDeviceToken.upsert({ where: { token }, update: { userId, platform }, create: { userId, token, platform } });
  }

  async enqueueNotification(tx: Prisma.TransactionClient, userId: string, type: string, title: string, body: string, data?: Record<string, unknown>) {
    const notification = await tx.notification.create({ data: { userId, type, title, body, ...(data ? { data: data as Prisma.InputJsonValue } : {}) } });
    const [user, preferences, devices, verification] = await Promise.all([
      tx.user.findUnique({ where: { id: userId }, select: { email: true, phone: true } }),
      tx.notificationPreference.findUnique({ where: { userId } }),
      tx.pushDeviceToken.findMany({ where: { userId }, select: { token: true } }),
      tx.verification.findUnique({ where: { userId }, select: { phoneVerified: true } }),
    ]);
    const outbox: Prisma.NotificationOutboxCreateManyInput[] = [];
    if (preferences?.pushEnabled !== false) for (const device of devices) outbox.push({ userId, channel: 'PUSH', destination: device.token, template: 'notification', payload: { title, body, data: { notificationId: notification.id, type, ...(data || {}) } as Prisma.InputJsonValue } });
    if (preferences?.emailEnabled !== false && user?.email) {
      const htmlBody = body.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      outbox.push({ userId, channel: 'EMAIL', destination: user.email, template: 'notification', payload: { subject: title, html: `<p>${htmlBody}</p>`, text: body } as Prisma.InputJsonValue });
    }
    if (preferences?.smsEnabled && verification?.phoneVerified && user?.phone) outbox.push({ userId, channel: 'SMS', destination: user.phone, template: 'notification', payload: { message: `${title}: ${body}` } as Prisma.InputJsonValue });
    if (outbox.length) await tx.notificationOutbox.createMany({ data: outbox });
    return notification;
  }

  async enqueue(userId: string, channel: 'PUSH' | 'EMAIL' | 'SMS', destination: string, template: string, payload: Record<string, unknown>) {
    return this.prisma.notificationOutbox.create({ data: { userId, channel, destination, template, payload: payload as Prisma.InputJsonObject, } });
  }

  @DistributedCron('0 15 3 * * *', 'delivery.cleanup-expired-data')
  async cleanupExpiredDeliveryData() {
    const otpCutoff = new Date(Date.now() - 24 * 60 * 60_000);
    const outboxCutoff = new Date(Date.now() - 90 * 24 * 60 * 60_000);
    await Promise.all([
      this.prisma.phoneOtpCode.deleteMany({ where: { OR: [{ expiresAt: { lt: otpCutoff } }, { consumedAt: { lt: otpCutoff } }] } }),
      this.prisma.notificationOutbox.deleteMany({ where: { status: { in: ['SENT', 'DEAD'] }, updatedAt: { lt: outboxCutoff } } }),
    ]);
  }

  @DistributedCron('*/15 * * * * *', 'delivery.dispatch-outbox')
  async dispatchOutbox() {
    // Recover work left in SENDING by a process crash; retries keep the same outbox ID.
    await this.prisma.notificationOutbox.updateMany({ where: { status: 'SENDING', updatedAt: { lt: new Date(Date.now() - 5 * 60_000) } }, data: { status: 'PENDING', nextAttemptAt: new Date() } });
    const due = await this.prisma.notificationOutbox.findMany({ where: { status: 'PENDING', nextAttemptAt: { lte: new Date() } }, orderBy: { createdAt: 'asc' }, take: 20 });
    for (const item of due) {
      const claim = await this.prisma.notificationOutbox.updateMany({ where: { id: item.id, status: 'PENDING' }, data: { status: 'SENDING', attempts: { increment: 1 } } });
      if (!claim.count) continue;
      try {
        const payload = item.payload as Record<string, unknown>;
        if (item.channel === 'PUSH') {
          const result = await this.sendPush(item.destination, String(payload.title || 'Haus Pro'), String(payload.body || ''), payload.data as Record<string, unknown> | undefined);
          if ('invalidToken' in result && result.invalidToken) {
            await this.prisma.pushDeviceToken.deleteMany({ where: { token: item.destination } });
            await this.prisma.notificationOutbox.update({ where: { id: item.id }, data: { status: 'DEAD', lastError: 'Invalid Expo push token' } });
            continue;
          }
        }
        else if (item.channel === 'EMAIL') await this.sendEmail(item.destination, String(payload.subject || 'Haus Pro'), String(payload.html || ''), String(payload.text || ''));
        else if (item.channel === 'SMS') await this.sendSms(item.destination, String(payload.message || ''));
        await this.prisma.notificationOutbox.update({ where: { id: item.id }, data: { status: 'SENT', sentAt: new Date(), lastError: null } });
      } catch (error) {
        const attempts = item.attempts + 1;
        const terminal = attempts >= 8;
        await this.prisma.notificationOutbox.update({ where: { id: item.id }, data: {
          status: terminal ? 'DEAD' : 'PENDING', lastError: error instanceof Error ? error.message.slice(0, 500) : 'Delivery failed',
          nextAttemptAt: new Date(Date.now() + Math.min(60 * 60_000, 1000 * 2 ** Math.min(attempts, 12))),
        } });
        this.logger.warn(`outbox delivery failed id=${item.id} channel=${item.channel} attempt=${attempts}`);
      }
    }
  }
}
