import { applyDatabasePoolDefaults } from './prisma.service';

describe('applyDatabasePoolDefaults', () => {
  const defaults = { connectionLimit: 12, poolTimeout: 8, connectTimeout: 5 };

  it('adds bounded pool settings when the connection URL does not specify them', () => {
    const result = new URL(applyDatabasePoolDefaults(
      'postgresql://app:secret@db.example.test:5432/hauspro?schema=public',
      defaults,
    ));

    expect(result.searchParams.get('schema')).toBe('public');
    expect(result.searchParams.get('connection_limit')).toBe('12');
    expect(result.searchParams.get('pool_timeout')).toBe('8');
    expect(result.searchParams.get('connect_timeout')).toBe('5');
    expect(result.password).toBe('secret');
  });

  it('preserves explicitly configured managed-pooler parameters', () => {
    const result = new URL(applyDatabasePoolDefaults(
      'postgresql://app:secret@pool.example.test:5432/hauspro?connection_limit=4&pool_timeout=20',
      defaults,
    ));

    expect(result.searchParams.get('connection_limit')).toBe('4');
    expect(result.searchParams.get('pool_timeout')).toBe('20');
    expect(result.searchParams.get('connect_timeout')).toBe('5');
  });

  it('rejects non-PostgreSQL database URLs', () => {
    expect(() => applyDatabasePoolDefaults('mysql://localhost/hauspro', defaults))
      .toThrow('DATABASE_URL must use postgres:// or postgresql://');
  });
});
