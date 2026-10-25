import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';

/**
 * Small, optional cache adapter for Upstash Redis REST.
 *
 * The API remains fully functional when Redis is not configured or is briefly
 * unavailable. Cache entries are only used for short-lived, user-scoped reads.
 */
@Injectable()
export class RedisCacheService {
  private readonly logger = new Logger(RedisCacheService.name);
  private readonly endpoint: string;
  private readonly token: string;
  private warnedUnavailable = false;
  private unavailableUntil = 0;

  constructor(config: ConfigService) {
    this.endpoint = (config.get<string>('REDIS_REST_URL') || '').replace(/\/+$/, '');
    this.token = config.get<string>('REDIS_REST_TOKEN') || '';
  }

  get enabled(): boolean {
    return Boolean(this.endpoint && this.token);
  }

  key(namespace: string, input: unknown): string {
    const digest = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    return `hauspro:v1:${namespace}:${digest}`;
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.enabled || Date.now() < this.unavailableUntil) return null;
    try {
      const result = await this.command(['GET', key]);
      if (typeof result !== 'string') return null;
      return JSON.parse(result) as T;
    } catch (error) {
      this.warnOnce(error);
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (!this.enabled || Date.now() < this.unavailableUntil || !Number.isInteger(ttlSeconds) || ttlSeconds < 1) return;
    try {
      await this.command(['SET', key, JSON.stringify(value), 'EX', String(ttlSeconds)]);
    } catch (error) {
      this.warnOnce(error);
    }
  }

  private async command(parts: string[]): Promise<unknown> {
    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(parts),
      signal: AbortSignal.timeout(250),
    });

    if (!response.ok) {
      throw new Error(`Redis REST returned HTTP ${response.status}`);
    }

    const payload = (await response.json()) as { result?: unknown; error?: string };
    if (payload.error) throw new Error('Redis REST command failed');
    this.unavailableUntil = 0;
    return payload.result ?? null;
  }

  private warnOnce(error: unknown): void {
    if (this.warnedUnavailable) return;
    this.warnedUnavailable = true;
    this.unavailableUntil = Date.now() + 30_000;
    const reason = error instanceof Error ? error.message : 'unknown error';
    this.logger.warn(`Redis cache unavailable; continuing without cache (${reason})`);
  }
}
