import { Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { randomUUID } from 'crypto';

const LEASE_MILLISECONDS = 5 * 60_000;
const HEARTBEAT_MILLISECONDS = 30_000;

type CronContext = {
  prisma?: {
    $queryRaw: <T = unknown>(...args: any[]) => Promise<T>;
    $executeRaw: (...args: any[]) => Promise<number>;
  };
  repo?: { prisma?: CronContext['prisma'] };
  logger?: Logger;
  log?: Logger;
};

/** Cross-instance cron lease backed by PostgreSQL. */
export function DistributedCron(cronTime: string | Date, lockName: string): MethodDecorator {
  return (target, propertyKey, descriptor: PropertyDescriptor) => {
    const original = descriptor.value as (...args: unknown[]) => unknown;
    const wrapped = async function (this: CronContext, ...args: unknown[]) {
      const prisma = this.prisma || this.repo?.prisma;
      if (!prisma?.$queryRaw || !prisma?.$executeRaw) throw new Error(`Distributed cron ${lockName} requires PrismaService`);

      const ownerToken = randomUUID();
      const acquired = await prisma.$queryRaw<Array<{ ownerToken: string }>>`
        INSERT INTO "ScheduledJobLock" ("name", "ownerToken", "expiresAt", "heartbeatAt", "updatedAt")
        VALUES (${lockName}, ${ownerToken}, now() + interval '5 minutes', now(), now())
        ON CONFLICT ("name") DO UPDATE
        SET "ownerToken" = EXCLUDED."ownerToken",
            "expiresAt" = EXCLUDED."expiresAt",
            "heartbeatAt" = now(),
            "updatedAt" = now()
        WHERE "ScheduledJobLock"."expiresAt" < now()
        RETURNING "ownerToken"
      `;
      if (!acquired.length) {
        (this.logger || this.log)?.debug(`scheduler.skip lock=${lockName} reason=already-running`);
        return;
      }

      let heartbeatInFlight = false;
      const heartbeat = setInterval(async () => {
        if (heartbeatInFlight) return;
        heartbeatInFlight = true;
        try {
          const updated = await prisma.$executeRaw`
            UPDATE "ScheduledJobLock"
            SET "expiresAt" = now() + interval '5 minutes', "heartbeatAt" = now(), "updatedAt" = now()
            WHERE "name" = ${lockName} AND "ownerToken" = ${ownerToken}
          `;
          if (!updated) (this.logger || this.log)?.error(`scheduler.lease_lost lock=${lockName}`);
        } catch {
          (this.logger || this.log)?.warn(`scheduler.heartbeat_failed lock=${lockName}`);
        } finally {
          heartbeatInFlight = false;
        }
      }, HEARTBEAT_MILLISECONDS);
      heartbeat.unref?.();

      try {
        return await original.apply(this, args);
      } finally {
        clearInterval(heartbeat);
        try {
          await prisma.$executeRaw`DELETE FROM "ScheduledJobLock" WHERE "name" = ${lockName} AND "ownerToken" = ${ownerToken}`;
        } catch {
          (this.logger || this.log)?.warn(`scheduler.release_failed lock=${lockName}`);
        }
      }
    };
    descriptor.value = wrapped;
    Cron(cronTime)(target, propertyKey, descriptor);
    return descriptor;
  };
}
