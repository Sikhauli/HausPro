import { RedisCacheService } from './redis-cache.service';

describe('RedisCacheService.incrementWindow', () => {
  const makeConfig = (values: Record<string, string>) => ({
    get: (key: string) => values[key],
  }) as any;

  it('uses one atomic Lua EVAL command to increment and set the window expiry', async () => {
    const service = new RedisCacheService(makeConfig({ REDIS_URL: 'rediss://cache.example:6379' }));
    const command = jest.spyOn(service as any, 'nativeCommand').mockResolvedValue(7);

    await expect(service.incrementWindow('hauspro:rate-limit:test', 60)).resolves.toBe(7);
    expect(command).toHaveBeenCalledWith([
      'EVAL',
      "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return count",
      '1',
      'hauspro:rate-limit:test',
      '60',
    ]);
  });

  it('rejects invalid TTL values instead of creating unbounded counters', async () => {
    const service = new RedisCacheService(makeConfig({ REDIS_URL: 'redis://cache.example:6379' }));
    await expect(service.incrementWindow('key', 0)).rejects.toThrow('Invalid Redis fixed-window counter arguments');
    await expect(service.incrementWindow('key', 86401)).rejects.toThrow('Invalid Redis fixed-window counter arguments');
  });

  it('returns null when no shared Redis backend is configured', async () => {
    const service = new RedisCacheService(makeConfig({}));
    await expect(service.incrementWindow('key', 60)).resolves.toBeNull();
  });

  it('supports Redis REST providers using the same atomic script', async () => {
    const service = new RedisCacheService(makeConfig({
      REDIS_REST_URL: 'https://cache.example',
      REDIS_REST_TOKEN: 'test-token',
    }));
    const command = jest.spyOn(service as any, 'restCommand').mockResolvedValue(2);

    await expect(service.incrementWindow('key', 60)).resolves.toBe(2);
    expect(command).toHaveBeenCalledWith(expect.arrayContaining(['EVAL', '1', 'key', '60']));
  });
});
