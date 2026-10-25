import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

const queryMetricsEnabled = process.env.DB_QUERY_METRICS === 'true';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('DB');

  constructor() {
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
