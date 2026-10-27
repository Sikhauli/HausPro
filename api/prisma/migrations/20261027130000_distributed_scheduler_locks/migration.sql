CREATE TABLE "ScheduledJobLock" (
  "name" TEXT NOT NULL,
  "ownerToken" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "heartbeatAt" TIMESTAMP(3) NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ScheduledJobLock_pkey" PRIMARY KEY ("name")
);
CREATE INDEX "ScheduledJobLock_expiresAt_idx" ON "ScheduledJobLock"("expiresAt");
