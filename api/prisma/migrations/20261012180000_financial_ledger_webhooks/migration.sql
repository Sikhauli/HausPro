CREATE TYPE "LedgerEntryType" AS ENUM (
  'PAYMENT_CAPTURED',
  'ESCROW_FUNDED',
  'PAYOUT_INITIATED',
  'PAYOUT_SETTLED',
  'REFUND_INITIATED',
  'REFUND_SETTLED',
  'PLATFORM_FEE',
  'REVERSAL'
);

CREATE TYPE "LedgerDirection" AS ENUM ('DEBIT', 'CREDIT');

CREATE TABLE "LedgerEntry" (
  "id" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "type" "LedgerEntryType" NOT NULL,
  "accountCode" TEXT NOT NULL,
  "direction" "LedgerDirection" NOT NULL,
  "jobId" TEXT NOT NULL,
  "paymentIntentId" TEXT,
  "escrowId" TEXT,
  "amountCents" INTEGER NOT NULL,
  "currency" TEXT NOT NULL,
  "providerReference" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LedgerEntry_amountCents_check" CHECK ("amountCents" > 0),
  CONSTRAINT "LedgerEntry_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$')
);
CREATE UNIQUE INDEX "LedgerEntry_idempotencyKey_key" ON "LedgerEntry"("idempotencyKey");
CREATE INDEX "LedgerEntry_jobId_createdAt_idx" ON "LedgerEntry"("jobId", "createdAt");
CREATE INDEX "LedgerEntry_paymentIntentId_createdAt_idx" ON "LedgerEntry"("paymentIntentId", "createdAt");
CREATE INDEX "LedgerEntry_escrowId_createdAt_idx" ON "LedgerEntry"("escrowId", "createdAt");
CREATE INDEX "LedgerEntry_type_createdAt_idx" ON "LedgerEntry"("type", "createdAt");

CREATE TABLE "ProviderWebhookEvent" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "payloadHash" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'RECEIVED',
  "processedAt" TIMESTAMP(3),
  "failureReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProviderWebhookEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProviderWebhookEvent_provider_eventId_key" ON "ProviderWebhookEvent"("provider", "eventId");
CREATE INDEX "ProviderWebhookEvent_provider_status_createdAt_idx" ON "ProviderWebhookEvent"("provider", "status", "createdAt");
