import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient, Prisma } from '@prisma/client';

export function applyDatabasePoolDefaults(
  databaseUrl: string,
  options: { connectionLimit: number; poolTimeout: number; connectTimeout: number },
): string {
  const parsed = new URL(databaseUrl);
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('DATABASE_URL must use postgres:// or postgresql://');
  }
  const defaults: Record<string, number> = {
    connection_limit: options.connectionLimit,
    pool_timeout: options.poolTimeout,
    connect_timeout: options.connectTimeout,
  };
  for (const [key, value] of Object.entries(defaults)) {
    // Explicit URL values (e.g. managed pooler settings) remain authoritative.
    if (!parsed.searchParams.has(key)) parsed.searchParams.set(key, String(value));
  }
  return parsed.toString();
}

@Injectable()
export class PrismaService extends PrismaClient<Prisma.PrismaClientOptions, 'query'> implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('DB');

  constructor(config: ConfigService) {
    const queryMetricsEnabled = config.get<string>('DB_QUERY_METRICS') === 'true';
    const databaseUrl = config.get<string>('DATABASE_URL');
    const connectionLimit = config.get<number>('DATABASE_POOL_CONNECTION_LIMIT', 10);
    const poolTimeout = config.get<number>('DATABASE_POOL_TIMEOUT_SECONDS', 10);
    const connectTimeout = config.get<number>('DATABASE_CONNECT_TIMEOUT_SECONDS', 10);
    const datasourceUrl = databaseUrl
      ? applyDatabasePoolDefaults(databaseUrl, { connectionLimit, poolTimeout, connectTimeout })
      : undefined;

    super({
      ...(datasourceUrl ? { datasourceUrl } : {}),
      log: queryMetricsEnabled ? [{ emit: 'event', level: 'query' }] : [],
    });

    if (queryMetricsEnabled) {
      // Deliberately record only timing and target metadata. Never log SQL
      // parameters, which can contain personal data, tokens, or financial data.
      this.$on('query', (event) => {
        this.logger.log(JSON.stringify({
          metric: 'db_query',
          durationMs: event.duration,
          target: event.target,
        }));
      });
    }
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
