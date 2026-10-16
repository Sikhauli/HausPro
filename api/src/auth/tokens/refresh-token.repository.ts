import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { RefreshToken } from '@prisma/client';

@Injectable()
export class RefreshTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: {
    userId: string;
    familyId: string;
    tokenHash: string;
    expiresAt: Date;
    deviceId?: string | null;
    devicePlatform?: string | null;
    userAgent?: string | null;
    createdByIp?: string | null;
  }): Promise<RefreshToken> {
    return this.prisma.refreshToken.create({ data });
  }

  async findByHash(tokenHash: string): Promise<RefreshToken | null> {
    return this.prisma.refreshToken.findUnique({ where: { tokenHash } });
  }

  /**
   * Atomic consume: only succeeds if the row is still active.
   * Returns the updated row or null if another process already consumed it.
   *
   * This is the critical concurrency-safe operation — prevents two concurrent
   * refreshes from both succeeding with the same token.
   */
  async consumeIfActive(id: string): Promise<RefreshToken | null> {
    const result = await this.prisma.refreshToken.updateMany({
      where: { id, consumedAt: null, revokedAt: null },
      data: { consumedAt: new Date() },
    });
    if (result.count === 0) return null;
    return this.prisma.refreshToken.findUnique({ where: { id } });
  }

  /** Revoke an entire family — used on reuse detection and logout. */
  async revokeFamily(familyId: string, reason: string): Promise<number> {
    const result = await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    return result.count;
  }

  /** Revoke all tokens for a user — used on password change, admin action. */
  async revokeAllForUser(userId: string, reason: string): Promise<number> {
    const result = await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    return result.count;
  }

  /** Cleanup job — call from a scheduled task. */
  async deleteExpired(before: Date): Promise<number> {
    const result = await this.prisma.refreshToken.deleteMany({
      where: { expiresAt: { lt: before } },
    });
    return result.count;
  }
}