import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import type { SafeUser } from '../auth.types';

export interface DeviceContext {
  deviceId?: string;
  devicePlatform?: 'ios' | 'android' | 'web';
  userAgent?: string;
  ip?: string;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  /* --------------------------- access tokens --------------------------- */

  issueAccessToken(user: SafeUser): string {
    return this.jwt.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
  }

  /* -------------------------- refresh tokens --------------------------- */

  /**
   * Generates a cryptographically random refresh token.
   * 48 bytes = 384 bits of entropy — far beyond any brute-force budget.
   * Base64url-encoded for URL/cookie safety.
   */
  generateRefreshToken(): string {
    return randomBytes(48).toString('base64url');
  }

  /**
   * Deterministic hash for storage. SHA-256 is fine here — the token already
   * has 384 bits of entropy, so there's nothing to brute-force.
   */
  hashRefreshToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  /**
   * Constant-time comparison for tokens presented by the client.
   * We don't strictly need this since we hash before lookup, but it makes
   * the contract explicit and defends against future refactors.
   */
  safeEqual(a: string, b: string): boolean {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    if (ba.length !== bb.length) return false;
    return timingSafeEqual(ba, bb);
  }

  newFamilyId(): string {
    return randomBytes(16).toString('hex');
  }

  get refreshTtlMs(): number {
    const days = Number(this.config.get('REFRESH_TOKEN_DAYS', 30));
    return days * 24 * 60 * 60 * 1000;
  }
}