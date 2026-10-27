import { SentryErrorReporter } from './sentry-error-reporter.service';

describe('SentryErrorReporter', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends a sanitized Sentry envelope and a low-PII operations alert', async () => {
    const values: Record<string, string> = {
      SENTRY_DSN: 'https://public-key@o0.ingest.sentry.io/12345',
      SENTRY_RELEASE: 'hauspro-api@test',
      NODE_ENV: 'test',
      OPERATIONS_ALERT_WEBHOOK_URL: 'https://hooks.slack.com/services/test',
    };
    const config = { get: (key: string, fallback?: string) => values[key] ?? fallback } as any;
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 200 } as Response);
    const reporter = new SentryErrorReporter(config);

    await reporter.captureException(new Error('Request failed for alice@example.com; token Bearer abc.def.ghi'), {
      correlationId: 'corr-1', method: 'POST',
      path: '/api/jobs/123e4567-e89b-12d3-a456-426614174000', statusCode: 500,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const sentryCall = fetchSpy.mock.calls[0];
    expect(String(sentryCall[0])).toContain('/api/12345/envelope/');
    expect(String(sentryCall[0])).toContain('sentry_key=public-key');
    const envelope = String(sentryCall[1]?.body).trim().split('\n');
    const event = JSON.parse(envelope[2]);
    expect(event.message.formatted).not.toContain('alice@example.com');
    expect(event.message.formatted).not.toContain('abc.def.ghi');
    expect(event.tags.route).toBe('/api/jobs/:id');

    const alert = JSON.parse(String(fetchSpy.mock.calls[1][1]?.body));
    expect(alert.text).toContain('HTTP 500 POST /api/jobs/:id');
    expect(alert.text).not.toContain('alice@example.com');
    expect(alert.text).not.toContain('abc.def.ghi');
  });

  it('deduplicates repeated alerts for the same route and error type within five minutes', async () => {
    const config = { get: (key: string) => key === 'OPERATIONS_ALERT_WEBHOOK_URL' ? 'https://hooks.slack.com/services/test' : undefined } as any;
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 200 } as Response);
    const reporter = new SentryErrorReporter(config);
    await reporter.captureException(new Error('database unavailable'), { method: 'GET', path: '/api/health/ready', statusCode: 500 });
    await reporter.captureException(new Error('database unavailable'), { method: 'GET', path: '/api/health/ready', statusCode: 500 });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
