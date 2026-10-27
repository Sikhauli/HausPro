import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';

type ErrorContext = {
  correlationId?: string;
  method?: string;
  path?: string;
  statusCode?: number;
};

function safeText(value: string): string {
  return value
    .replace(/Bearer\s+[A-Za-z0-9._~-]+/gi, 'Bearer [REDACTED]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/\b(?:\d[ -]?){13,19}\b/g, '[REDACTED_NUMBER]')
    .slice(0, 1000);
}

function safeRoute(value: string): string {
  return value
    .split('?')[0]
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi, ':id')
    .replace(/\/\d+(?=\/|$)/g, '/:id')
    .slice(0, 180);
}

function stackFrames(stack?: string) {
  if (!stack) return [];
  return stack.split('\n').slice(1, 25).map((line) => {
    const withFunction = line.match(/^\s*at (.*?) \((.*):(\d+):(\d+)\)$/);
    if (withFunction) return { function: withFunction[1], filename: withFunction[2], lineno: Number(withFunction[3]), colno: Number(withFunction[4]), in_app: withFunction[2].includes('/src/') };
    const withoutFunction = line.match(/^\s*at (.*):(\d+):(\d+)$/);
    if (withoutFunction) return { filename: withoutFunction[1], lineno: Number(withoutFunction[2]), colno: Number(withoutFunction[3]), in_app: withoutFunction[1].includes('/src/') };
    return null;
  }).filter(Boolean).reverse();
}

@Injectable()
export class SentryErrorReporter {
  private readonly logger = new Logger(SentryErrorReporter.name);
  private readonly lastAlertAt = new Map<string, number>();

  constructor(private readonly config: ConfigService) {}

  async captureException(exception: unknown, context: ErrorContext = {}): Promise<void> {
    const error = exception instanceof Error ? exception : new Error(String(exception));
    await Promise.all([this.sendSentry(error, context), this.sendOperationsAlert(error, context)]);
  }

  private async sendSentry(error: Error, context: ErrorContext): Promise<void> {
    const dsnValue = this.config.get<string>('SENTRY_DSN');
    if (!dsnValue) return;
    try {
      const dsn = new URL(dsnValue);
      const publicKey = dsn.username;
      const projectId = dsn.pathname.split('/').filter(Boolean).pop();
      if (dsn.protocol !== 'https:' || !publicKey || !projectId) {
        this.logger.warn('sentry.capture_skipped reason=invalid_dsn');
        return;
      }
      const eventId = randomUUID().replace(/-/g, '');
      const endpoint = new URL(`/api/${encodeURIComponent(projectId)}/envelope/`, dsn.origin);
      endpoint.searchParams.set('sentry_key', publicKey);
      endpoint.searchParams.set('sentry_version', '7');
      endpoint.searchParams.set('sentry_client', 'hauspro-api/1.0.0');
      const message = safeText(error.message || error.name);
      const event = {
        event_id: eventId,
        timestamp: Date.now() / 1000,
        platform: 'node',
        level: 'error',
        logger: 'hauspro-api',
        environment: this.config.get<string>('NODE_ENV', 'development'),
        ...(this.config.get<string>('SENTRY_RELEASE') ? { release: this.config.get<string>('SENTRY_RELEASE') } : {}),
        message: { formatted: message },
        exception: { values: [{ type: safeText(error.name || 'Error'), value: message, ...(error.stack ? { stacktrace: { frames: stackFrames(error.stack) } } : {}) }] },
        tags: {
          correlation_id: safeText(context.correlationId || 'unknown'),
          http_method: safeText(context.method || 'unknown'),
          route: safeRoute(context.path || '/'),
          http_status: String(context.statusCode || 500),
        },
      };
      const envelope = [
        JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString(), dsn: dsnValue, sdk: { name: 'hauspro.node', version: '1.0.0' } }),
        JSON.stringify({ type: 'event' }),
        JSON.stringify(event),
        '',
      ].join('\n');
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/x-sentry-envelope' },
        body: envelope,
        signal: AbortSignal.timeout(2500),
      });
      if (!response.ok) this.logger.warn(`sentry.capture_failed status=${response.status}`);
    } catch {
      this.logger.warn('sentry.capture_failed reason=transport_or_dsn_error');
    }
  }

  private async sendOperationsAlert(error: Error, context: ErrorContext): Promise<void> {
    const webhook = this.config.get<string>('OPERATIONS_ALERT_WEBHOOK_URL');
    if (!webhook) return;
    const route = safeRoute(context.path || '/');
    const fingerprint = `${context.statusCode || 500}:${context.method || 'UNKNOWN'}:${route}:${error.name}`;
    const now = Date.now();
    if (now - (this.lastAlertAt.get(fingerprint) || 0) < 5 * 60_000) return;
    this.lastAlertAt.set(fingerprint, now);
    if (this.lastAlertAt.size > 500) {
      for (const [key, value] of this.lastAlertAt) if (now - value > 10 * 60_000) this.lastAlertAt.delete(key);
    }
    try {
      const url = new URL(webhook);
      if (url.protocol !== 'https:') return;
      const text = `[HausPro API] HTTP ${context.statusCode || 500} ${context.method || 'UNKNOWN'} ${route}; error type: ${safeText(error.name || 'Error')}; correlation ID: ${safeText(context.correlationId || 'unknown')}. See Sentry for the sanitized exception.`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(2500),
      });
      if (!response.ok) this.logger.warn(`operations_alert.failed status=${response.status}`);
    } catch {
      this.logger.warn('operations_alert.failed reason=transport_error');
    }
  }
}
