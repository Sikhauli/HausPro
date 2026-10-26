import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient, Prisma } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient<Prisma.PrismaClientOptions, 'query'> implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('DB');

  constructor(config: ConfigService) {
    const queryMetricsEnabled = config.get<string>('DB_QUERY_METRICS') === 'true';
    super({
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
