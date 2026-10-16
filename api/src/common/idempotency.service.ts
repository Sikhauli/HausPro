import { ConflictException, Injectable, BadRequestException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';

const MAX_KEY_LENGTH = 200;
const PENDING_KEY_TTL_MS = 15 * 60 * 1000;

@Injectable()
export class IdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  hash(body: unknown): string {
    return createHash('sha256').update(JSON.stringify(body ?? {})).digest('hex');
  }

  async begin(key: string | undefined, userId: string, route: string, body: unknown) {
    if (!key) return null;
    const normalizedKey = key.trim();
    if (!normalizedKey || normalizedKey.length > MAX_KEY_LENGTH || !/^[A-Za-z0-9._:-]+$/.test(normalizedKey)) {
      throw new BadRequestException(`Idempotency-Key must contain 1-${MAX_KEY_LENGTH} letters, numbers, dots, underscores, colons or hyphens`);
    }

    const requestHash = this.hash(body);
    const staleBefore = new Date(Date.now() - PENDING_KEY_TTL_MS);

    // A crashed request must not leave a key permanently locked. Job creation also
    // uses the idempotency key as a stable client-generated ID, so retrying after
    // expiry still resolves to the same job rather than creating a duplicate.
    await this.prisma.idempotencyKey.deleteMany({
      where: { key: normalizedKey, userId, route, statusCode: null, createdAt: { lt: staleBefore } },
    });

    try {
      await this.prisma.idempotencyKey.create({
        data: { key: normalizedKey, userId, route, requestHash },
      });
      return null;
    } catch (error) {
      if (!this.isUniqueConstraintError(error)) throw error;
    }

    const existing = await this.prisma.idempotencyKey.findUnique({
      where: { key_userId_route: { key: normalizedKey, userId, route } },
    });
    if (!existing) throw new ConflictException('Request is being processed; retry shortly');
    if (existing.requestHash !== requestHash) {
      throw new ConflictException('Idempotency key was already used with a different request');
    }
    if (existing.responseJson !== null && existing.responseJson !== undefined) return existing;
    throw new ConflictException('An identical request is still being processed; retry shortly');
  }

  async finish(key: string | undefined, userId: string, route: string, statusCode: number, responseJson: unknown) {
    if (!key) return;
    await this.prisma.idempotencyKey.update({
      where: { key_userId_route: { key: key.trim(), userId, route } },
      data: { statusCode, responseJson: responseJson as any },
    });
  }

  async abort(key: string | undefined, userId: string, route: string) {
    if (!key) return;
    await this.prisma.idempotencyKey.deleteMany({
      where: { key: key.trim(), userId, route, statusCode: null },
    });
  }


  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeExpiredKeys() {
    const now = Date.now();
    const stalePendingBefore = new Date(now - PENDING_KEY_TTL_MS);
    const completedBefore = new Date(now - 30 * 24 * 60 * 60 * 1000);
    await this.prisma.idempotencyKey.deleteMany({
      where: {
        OR: [
          { statusCode: null, createdAt: { lt: stalePendingBefore } },
          { statusCode: { not: null }, createdAt: { lt: completedBefore } },
        ],
      },
    });
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: unknown }).code === 'P2002';
  }
}
