// api/src/auth/tokens/refresh-token.cleanup.ts
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RefreshTokenRepository } from './refresh-token.repository';

@Injectable()
export class RefreshTokenCleanup {
  private readonly log = new Logger(RefreshTokenCleanup.name);

  constructor(private readonly repo: RefreshTokenRepository) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purge() {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // keep 7 days of history
    const deleted = await this.repo.deleteExpired(cutoff);
    if (deleted > 0) this.log.log(`purged ${deleted} expired refresh tokens`);
  }
}