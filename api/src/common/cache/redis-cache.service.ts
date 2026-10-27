import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { connect as connectTcp, Socket } from 'node:net';
import { connect as connectTls, TLSSocket } from 'node:tls';

type RedisSocket = Socket | TLSSocket;
type ParsedReply = { value: unknown; consumed: number } | null;

/**
 * Optional native Redis cache adapter supporting redis:// and rediss:// URLs.
 * Uses Node's built-in TCP/TLS modules, so no extra runtime dependency is
 * needed. The cache is best-effort: failures never break API requests.
 */
@Injectable()
export class RedisCacheService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisCacheService.name);
  private readonly redisUrl: string;
  private readonly restEndpoint: string;
  private readonly restToken: string;
  private warnedUnavailable = false;
  private unavailableUntil = 0;

  constructor(config: ConfigService) {
    this.redisUrl = config.get<string>('REDIS_URL') || '';
    this.restEndpoint = (config.get<string>('REDIS_REST_URL') || '').replace(/\/+$/, '');
    this.restToken = config.get<string>('REDIS_REST_TOKEN') || '';
  }

  get enabled(): boolean {
    return Boolean(this.redisUrl || (this.restEndpoint && this.restToken));
  }

  key(namespace: string, input: unknown): string {
    const digest = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    return `hauspro:v1:${namespace}:${digest}`;
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.enabled || Date.now() < this.unavailableUntil) return null;
    try {
      const result = this.redisUrl
        ? await this.nativeCommand(['GET', key])
        : await this.restCommand(['GET', key]);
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
      const command = ['SET', key, JSON.stringify(value), 'EX', String(ttlSeconds)];
      if (this.redisUrl) await this.nativeCommand(command);
      else await this.restCommand(command);
    } catch (error) {
      this.warnOnce(error);
    }
  }

  /**
   * Atomically increments a fixed-window counter in Redis and assigns its TTL
   * on the first hit. Unlike GET/SET, the Lua script cannot lose increments
   * when several API replicas receive requests simultaneously.
   *
   * Returns null when Redis is not configured or temporarily unavailable.
   * Callers protecting production-sensitive routes must fail closed on null.
   */
  async incrementWindow(key: string, ttlSeconds: number): Promise<number | null> {
    if (!this.enabled || Date.now() < this.unavailableUntil) return null;
    if (!key || key.length > 512 || !Number.isInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > 86400) {
      throw new Error('Invalid Redis fixed-window counter arguments');
    }

    const script = "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return count";
    try {
      const result = this.redisUrl
        ? await this.nativeCommand(['EVAL', script, '1', key, String(ttlSeconds)])
        : await this.restCommand(['EVAL', script, '1', key, String(ttlSeconds)]);
      const count = typeof result === 'number' ? result : Number(result);
      if (!Number.isSafeInteger(count) || count < 1) throw new Error('Redis returned an invalid fixed-window counter');
      return count;
    } catch (error) {
      this.warnOnce(error);
      return null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    // Connections are short-lived and closed after each command.
  }

  private async nativeCommand(parts: string[]): Promise<unknown> {
    const url = new URL(this.redisUrl);
    if (url.protocol !== 'redis:' && url.protocol !== 'rediss:') {
      throw new Error('REDIS_URL must use redis:// or rediss://');
    }
    if (!url.hostname) throw new Error('REDIS_URL has no host');
    const port = Number(url.port || 6379);
    const databaseText = url.pathname.replace(/^\//, '');
    const database = databaseText ? Number(databaseText) : 0;
    if (!Number.isInteger(port) || port < 1 || port > 65535 || !Number.isInteger(database) || database < 0) {
      throw new Error('REDIS_URL contains an invalid port or database index');
    }

    const socket: RedisSocket = url.protocol === 'rediss:'
      ? connectTls({ host: url.hostname, port, servername: url.hostname, rejectUnauthorized: true })
      : connectTcp({ host: url.hostname, port });

    try {
      socket.setTimeout(1500, () => socket.destroy(new Error('Redis connection or command timed out')));
      await this.waitForConnect(socket, url.protocol === 'rediss:');
      socket.setTimeout(1000, () => socket.destroy(new Error('Redis command timed out')));

      const username = decodeURIComponent(url.username);
      const password = decodeURIComponent(url.password);
      if (password) {
        const authReply = await this.sendCommand(socket, username ? ['AUTH', username, password] : ['AUTH', password]);
        if (authReply !== 'OK') throw new Error('Redis authentication failed');
      }
      if (database !== 0) {
        const selectReply = await this.sendCommand(socket, ['SELECT', String(database)]);
        if (selectReply !== 'OK') throw new Error('Redis database selection failed');
      }
      return await this.sendCommand(socket, parts);
    } finally {
      socket.destroy();
    }
  }

  private waitForConnect(socket: RedisSocket, tls: boolean): Promise<void> {
    return new Promise((resolve, reject) => {
      const event = tls ? 'secureConnect' : 'connect';
      const cleanup = () => {
        socket.off(event, onConnect);
        socket.off('error', onError);
      };
      const onConnect = () => { cleanup(); resolve(); };
      const onError = (error: Error) => { cleanup(); reject(error); };
      socket.once(event, onConnect);
      socket.once('error', onError);
    });
  }

  private sendCommand(socket: RedisSocket, parts: string[]): Promise<unknown> {
    const payload = `*${parts.length}\r\n` + parts.map(part => {
      const value = String(part);
      return `$${Buffer.byteLength(value)}\r\n${value}\r\n`;
    }).join('');

    return new Promise((resolve, reject) => {
      let buffer = Buffer.alloc(0);
      const cleanup = () => {
        socket.off('data', onData);
        socket.off('error', onError);
        socket.off('close', onClose);
      };
      const finish = (error?: Error, value?: unknown) => {
        cleanup();
        if (error) reject(error);
        else resolve(value);
      };
      const onData = (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk]);
        const parsed = this.parseReply(buffer);
        if (!parsed) return;
        if (parsed.value instanceof Error) return finish(parsed.value);
        finish(undefined, parsed.value);
      };
      const onError = (error: Error) => finish(error);
      const onClose = () => finish(new Error('Redis connection closed before a reply arrived'));
      socket.on('data', onData);
      socket.once('error', onError);
      socket.once('close', onClose);
      socket.write(payload, error => { if (error) finish(error); });
    });
  }

  private parseReply(buffer: Buffer, offset = 0): ParsedReply {
    if (offset >= buffer.length) return null;
    const marker = String.fromCharCode(buffer[offset]);
    const lineEnd = buffer.indexOf('\r\n', offset);
    if (lineEnd < 0) return null;
    const line = buffer.toString('utf8', offset + 1, lineEnd);
    const next = lineEnd + 2;

    if (marker === '+' ) return { value: line, consumed: next };
    if (marker === '-') return { value: new Error('Redis command returned an error'), consumed: next };
    if (marker === ':') return { value: Number(line), consumed: next };
    if (marker === '$') {
      const length = Number(line);
      if (length === -1) return { value: null, consumed: next };
      if (!Number.isInteger(length) || length < 0) throw new Error('Invalid Redis bulk reply');
      if (buffer.length < next + length + 2) return null;
      return { value: buffer.toString('utf8', next, next + length), consumed: next + length + 2 };
    }
    if (marker === '*') {
      const count = Number(line);
      if (count === -1) return { value: null, consumed: next };
      if (!Number.isInteger(count) || count < 0) throw new Error('Invalid Redis array reply');
      const values: unknown[] = [];
      let cursor = next;
      for (let index = 0; index < count; index += 1) {
        const child = this.parseReply(buffer, cursor);
        if (!child) return null;
        values.push(child.value);
        cursor = child.consumed;
      }
      return { value: values, consumed: cursor };
    }
    throw new Error('Unsupported Redis response format');
  }

  private async restCommand(parts: string[]): Promise<unknown> {
    const response = await fetch(this.restEndpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.restToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(parts),
      signal: AbortSignal.timeout(750),
    });
    if (!response.ok) throw new Error(`Redis REST returned HTTP ${response.status}`);
    const payload = (await response.json()) as { result?: unknown; error?: string };
    if (payload.error) throw new Error('Redis REST command failed');
    return payload.result ?? null;
  }

  private warnOnce(error: unknown): void {
    if (this.warnedUnavailable) return;
    this.warnedUnavailable = true;
    this.unavailableUntil = Date.now() + 30_000;
    const reason = error instanceof Error ? error.message : 'unknown error';
    // Never log the connection URL, username, password, or command arguments.
    this.logger.warn(`Redis cache unavailable; continuing without cache (${reason})`);
  }
}
