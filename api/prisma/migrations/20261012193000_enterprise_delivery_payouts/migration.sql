ALTER TABLE "BankAccount" ADD COLUMN "accountType" TEXT NOT NULL DEFAULT 'current';
ALTER TABLE "BankAccount" ADD COLUMN "accountTypeConfirmedAt" TIMESTAMP(3);

ALTER TYPE "EscrowStatus" ADD VALUE IF NOT EXISTS 'PAYOUT_PENDING';
ALTER TYPE "EscrowStatus" ADD VALUE IF NOT EXISTS 'PAYOUT_REVERSED';

CREATE TABLE "PayoutTransfer" (
  "id" TEXT NOT NULL,
  "escrowId" TEXT NOT NULL,
  "jobId" TEXT NOT NULL,
  "proId" TEXT NOT NULL,
  "resolutionDisputeId" TEXT,
  "approvedById" TEXT,
  "provider" TEXT NOT NULL DEFAULT 'stitch',
  "providerReference" TEXT,
  "nonce" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "currency" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'QUEUED',
  "failureReason" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "submittedAt" TIMESTAMP(3),
  "settledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PayoutTransfer_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayoutTransfer_escrowId_key" ON "PayoutTransfer"("escrowId");
CREATE UNIQUE INDEX "PayoutTransfer_providerReference_key" ON "PayoutTransfer"("providerReference");
CREATE UNIQUE INDEX "PayoutTransfer_nonce_key" ON "PayoutTransfer"("nonce");
CREATE INDEX "PayoutTransfer_status_nextAttemptAt_idx" ON "PayoutTransfer"("status", "nextAttemptAt");
CREATE INDEX "PayoutTransfer_proId_createdAt_idx" ON "PayoutTransfer"("proId", "createdAt");

CREATE TABLE "NotificationOutbox" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "destination" TEXT NOT NULL,
  "template" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastError" TEXT,
  "sentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NotificationOutbox_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "NotificationOutbox_status_nextAttemptAt_idx" ON "NotificationOutbox"("status", "nextAttemptAt");
CREATE INDEX "NotificationOutbox_userId_createdAt_idx" ON "NotificationOutbox"("userId", "createdAt");

CREATE TABLE "PhoneOtpCode" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "verifiedAt" TIMESTAMP(3),
  "consumedAt" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PhoneOtpCode_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PhoneOtpCode_userId_expiresAt_idx" ON "PhoneOtpCode"("userId", "expiresAt");
CREATE INDEX "PhoneOtpCode_phone_createdAt_idx" ON "PhoneOtpCode"("phone", "createdAt");

CREATE TABLE "PushDeviceToken" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "platform" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PushDeviceToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PushDeviceToken_token_key" ON "PushDeviceToken"("token");
CREATE INDEX "PushDeviceToken_userId_updatedAt_idx" ON "PushDeviceToken"("userId", "updatedAt");

CREATE TABLE "RefundTransfer" (
  "id" TEXT NOT NULL,
  "disputeId" TEXT NOT NULL,
  "escrowId" TEXT NOT NULL,
  "jobId" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'stitch',
  "providerReference" TEXT,
  "nonce" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "currency" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'QUEUED',
  "failureReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "settledAt" TIMESTAMP(3),
  CONSTRAINT "RefundTransfer_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RefundTransfer_disputeId_key" ON "RefundTransfer"("disputeId");
CREATE UNIQUE INDEX "RefundTransfer_providerReference_key" ON "RefundTransfer"("providerReference");
CREATE UNIQUE INDEX "RefundTransfer_nonce_key" ON "RefundTransfer"("nonce");
CREATE INDEX "RefundTransfer_status_createdAt_idx" ON "RefundTransfer"("status", "createdAt");
