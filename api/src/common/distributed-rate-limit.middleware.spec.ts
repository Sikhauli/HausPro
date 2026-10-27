import { DistributedRateLimitMiddleware } from './distributed-rate-limit.middleware';

describe('DistributedRateLimitMiddleware', () => {
  const makeResponse = () => {
    const headers: Record<string, string> = {};
    const res: any = {
      headers,
      statusCode: 200,
      body: undefined,
      setHeader: jest.fn((name: string, value: string) => { headers[name] = value; }),
      status: jest.fn(function (this: any, code: number) { this.statusCode = code; return this; }),
      json: jest.fn(function (this: any, body: unknown) { this.body = body; return this; }),
    };
    return res;
  };

  const makeRequest = (method = 'POST', path = '/api/auth/login') => ({
    method,
    path,
    ip: '203.0.113.10',
    socket: { remoteAddress: '203.0.113.10' },
  });

  it('uses a shared Redis counter and rejects requests above the route limit', async () => {
    const redis = {
      key: jest.fn().mockReturnValue('hauspro:v1:rate-limit-v1:hashed'),
      incrementWindow: jest.fn().mockResolvedValue(21),
    } as any;
    const config = { get: jest.fn().mockReturnValue('production') } as any;
    const middleware = new DistributedRateLimitMiddleware(redis, config);
    const res = makeResponse();
    const next = jest.fn();

    await middleware.use(makeRequest() as any, res, next);

    expect(redis.incrementWindow).toHaveBeenCalledWith('hauspro:v1:rate-limit-v1:hashed', 60);
    expect(redis.key).toHaveBeenCalledWith('rate-limit-v1', expect.objectContaining({ scope: 'auth-mutation', ip: expect.any(String), window: expect.any(Number) }));
    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.headers['Retry-After']).toBe('60');
    expect(next).not.toHaveBeenCalled();
  });

  it('fails closed for protected routes when the shared limiter is unavailable in production', async () => {
    const redis = { key: jest.fn().mockReturnValue('key'), incrementWindow: jest.fn().mockResolvedValue(null) } as any;
    const config = { get: jest.fn().mockReturnValue('production') } as any;
    const middleware = new DistributedRateLimitMiddleware(redis, config);
    const res = makeResponse();
    const next = jest.fn();

    await middleware.use(makeRequest() as any, res, next);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(next).not.toHaveBeenCalled();
  });

  it('does not rate limit safe reads or unrelated routes', async () => {
    const redis = { key: jest.fn(), incrementWindow: jest.fn() } as any;
    const middleware = new DistributedRateLimitMiddleware(redis, { get: jest.fn() } as any);
    const next = jest.fn();

    await middleware.use(makeRequest('GET', '/api/payments') as any, makeResponse(), next);
    await middleware.use(makeRequest('POST', '/api/jobs') as any, makeResponse(), next);

    expect(redis.incrementWindow).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(2);
  });

  it('allows requests within the limit and emits remaining quota', async () => {
    const redis = { key: jest.fn().mockReturnValue('key'), incrementWindow: jest.fn().mockResolvedValue(3) } as any;
    const middleware = new DistributedRateLimitMiddleware(redis, { get: jest.fn().mockReturnValue('production') } as any);
    const res = makeResponse();
    const next = jest.fn();

    await middleware.use(makeRequest() as any, res, next);

    expect(res.headers['RateLimit-Limit']).toBe('20');
    expect(res.headers['RateLimit-Remaining']).toBe('17');
    expect(next).toHaveBeenCalledTimes(1);
  });
  it('does not consume client mutation quota for signed provider webhooks', async () => {
    const redis = { key: jest.fn(), incrementWindow: jest.fn() } as any;
    const middleware = new DistributedRateLimitMiddleware(redis, { get: jest.fn() } as any);
    const next = jest.fn();

    await middleware.use(makeRequest('POST', '/api/payments/webhooks/paystack') as any, makeResponse(), next);

    expect(redis.incrementWindow).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

});
