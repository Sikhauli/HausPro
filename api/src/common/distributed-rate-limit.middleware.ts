import { Injectable, NestMiddleware } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import { RedisCacheService } from './cache/redis-cache.service';

type LimitRule = { scope: string; limit: number };

/**
 * Shared fixed-window limits for sensitive public and financial operations.
 * The counter is atomic in Redis, so limits apply across API replicas.
 * Production fails closed if the shared limiter is unavailable; development
 * can continue without Redis and still uses the Nest throttler's local guard.
 */
@Injectable()
export class DistributedRateLimitMiddleware implements NestMiddleware {
  constructor(
    private readonly redis: RedisCacheService,
    private readonly config: ConfigService,
  ) {}

  async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    const rule = this.matchRule(req.method, req.path);
    if (!rule) return next();

    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const window = Math.floor(now / 60_000);
    const key = this.redis.key('rate-limit-v1', {
      scope: rule.scope,
      ip: createHash('sha256').update(ip).digest('hex'),
      window,
    });

    const count = await this.redis.incrementWindow(key, 60);
    if (count === null) {
      if (this.config.get<string>('NODE_ENV') === 'production') {
        res.status(503).json({
          statusCode: 503,
          error: 'Service Unavailable',
          message: 'Request protection is temporarily unavailable; retry shortly.',
        });
        return;
      }
      return next();
    }

    res.setHeader('RateLimit-Limit', String(rule.limit));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, rule.limit - count)));
    // The Redis key includes the wall-clock minute, so this reset timestamp matches the actual quota window.
    res.setHeader('RateLimit-Reset', String((window + 1) * 60));
    if (count > rule.limit) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({
        statusCode: 429,
        error: 'Too Many Requests',
        message: 'Too many requests. Please wait before trying again.',
      });
      return;
    }
    next();
  }

  private matchRule(method: string, path: string): LimitRule | null {
    const verb = method.toUpperCase();
    const normalizedPath = path.replace(/^\/api(?=\/|$)/, '');

    if (
      verb !== 'GET' && verb !== 'HEAD' && verb !== 'OPTIONS' &&
      /^\/auth\/(?:login|register|refresh|otp(?:\/|$)|password-reset(?:\/|$)|forgot-password(?:\/|$)|verify(?:\/|$))/i.test(normalizedPath)
    ) {
      return { scope: 'auth-mutation', limit: 20 };
    }

    // Provider webhooks have independent HMAC verification, provider-side verification,
    // and idempotent event handling. Do not share the client mutation quota with Paystack.
    if (/^\\/payments\\/webhooks(?:\\/|$)/i.test(normalizedPath)) return null;

    if (
      verb !== 'GET' && verb !== 'HEAD' && verb !== 'OPTIONS' &&
      /^\/(?:payments|escrow|disputes)(?:\/|$)/i.test(normalizedPath)
    ) {
      return { scope: 'financial-mutation', limit: 30 };
    }

    if (
      verb !== 'GET' && verb !== 'HEAD' && verb !== 'OPTIONS' &&
      /^\/admin(?:\/|$)/i.test(normalizedPath)
    ) {
      return { scope: 'admin-mutation', limit: 30 };
    }

    return null;
  }
}
