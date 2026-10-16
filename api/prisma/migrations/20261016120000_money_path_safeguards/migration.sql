ALTER TYPE "VerificationAssetKind" ADD VALUE IF NOT EXISTS 'ID_FRONT';
ALTER TYPE "VerificationAssetKind" ADD VALUE IF NOT EXISTS 'ID_BACK';
-- Additive development migration: payout safety window and database-enforced ledger integrity.
ALTER TABLE "BankAccount" ADD COLUMN IF NOT EXISTS "payoutHoldUntil" TIMESTAMP(3);
ALTER TABLE "BankAccount" ADD COLUMN IF NOT EXISTS "lastChangedAt" TIMESTAMP(3);
ALTER TABLE "PayoutTransfer" ADD COLUMN IF NOT EXISTS "platformFeeCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Dispute" ADD COLUMN IF NOT EXISTS "priorEscrowStatus" "EscrowStatus";
ALTER TABLE "Dispute" ADD COLUMN IF NOT EXISTS "resolutionApprovalAction" TEXT;
ALTER TABLE "Dispute" ADD COLUMN IF NOT EXISTS "resolutionApprovedById" TEXT;
ALTER TABLE "Dispute" ADD COLUMN IF NOT EXISTS "resolutionApprovedAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "PaymentAttempt" (
  "id" TEXT NOT NULL,
  "paymentIntentId" TEXT NOT NULL,
  "attemptNumber" INTEGER NOT NULL,
  "externalReference" TEXT NOT NULL,
  "providerReference" TEXT,
  "checkoutUrl" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PROCESSING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PaymentAttempt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PaymentAttempt_paymentIntentId_fkey" FOREIGN KEY ("paymentIntentId") REFERENCES "PaymentIntent"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentAttempt_externalReference_key" ON "PaymentAttempt"("externalReference");
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentAttempt_providerReference_key" ON "PaymentAttempt"("providerReference");
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentAttempt_paymentIntentId_attemptNumber_key" ON "PaymentAttempt"("paymentIntentId", "attemptNumber");
CREATE INDEX IF NOT EXISTS "PaymentAttempt_paymentIntentId_status_idx" ON "PaymentAttempt"("paymentIntentId", "status");
CREATE INDEX IF NOT EXISTS "PaymentAttempt_status_updatedAt_idx" ON "PaymentAttempt"("status", "updatedAt");
ALTER TABLE "ProviderWebhookEvent" ADD COLUMN IF NOT EXISTS "paymentAttemptId" TEXT;

INSERT INTO "PaymentAttempt" ("id", "paymentIntentId", "attemptNumber", "externalReference", "providerReference", "checkoutUrl", "status", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, p."id", 1, p."id", p."providerReference", p."checkoutUrl", p."status"::text, p."createdAt", p."updatedAt"
FROM "PaymentIntent" p
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION hauspro_reject_ledger_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'LedgerEntry is append-only; UPDATE and DELETE are forbidden' USING ERRCODE = '55000';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS ledger_entry_immutable ON "LedgerEntry";
CREATE TRIGGER ledger_entry_immutable BEFORE UPDATE OR DELETE ON "LedgerEntry"
FOR EACH ROW EXECUTE FUNCTION hauspro_reject_ledger_mutation();

CREATE OR REPLACE FUNCTION hauspro_assert_journal_balanced() RETURNS trigger AS $$
DECLARE debit_total BIGINT; credit_total BIGINT;
BEGIN
  SELECT COALESCE(SUM(CASE WHEN "direction" = 'DEBIT' THEN "amountCents" ELSE 0 END), 0),
         COALESCE(SUM(CASE WHEN "direction" = 'CREDIT' THEN "amountCents" ELSE 0 END), 0)
    INTO debit_total, credit_total FROM "LedgerEntry"
   WHERE "journalId" = NEW."journalId" AND "currency" = NEW."currency";
  IF debit_total <> credit_total THEN
    RAISE EXCEPTION 'Unbalanced ledger journal % (%): debits %, credits %', NEW."journalId", NEW."currency", debit_total, credit_total
      USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS ledger_journal_balanced ON "LedgerEntry";
CREATE CONSTRAINT TRIGGER ledger_journal_balanced AFTER INSERT ON "LedgerEntry"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION hauspro_assert_journal_balanced();


CREATE TABLE IF NOT EXISTS "LedgerReconciliationSnapshot" (
  "id" TEXT NOT NULL DEFAULT 'global',
  "byCurrency" JSONB NOT NULL,
  "unbalancedJournals" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LedgerReconciliationSnapshot_pkey" PRIMARY KEY ("id")
);

-- Foreign keys are NOT VALID initially so a development database with old
-- orphaned rows can be inspected; PostgreSQL enforces them for all new writes.
DO $$ BEGIN
  ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_paymentIntentId_fkey" FOREIGN KEY ("paymentIntentId") REFERENCES "PaymentIntent"("id") ON DELETE RESTRICT NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "EscrowTransaction"("id") ON DELETE RESTRICT NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "PayoutTransfer" ADD CONSTRAINT "PayoutTransfer_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "EscrowTransaction"("id") ON DELETE RESTRICT NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "PayoutTransfer" ADD CONSTRAINT "PayoutTransfer_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "PayoutTransfer" ADD CONSTRAINT "PayoutTransfer_proId_fkey" FOREIGN KEY ("proId") REFERENCES "User"("id") ON DELETE RESTRICT NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "RefundTransfer" ADD CONSTRAINT "RefundTransfer_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "EscrowTransaction"("id") ON DELETE RESTRICT NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "RefundTransfer" ADD CONSTRAINT "RefundTransfer_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "RefundTransfer" ADD CONSTRAINT "RefundTransfer_disputeId_fkey" FOREIGN KEY ("disputeId") REFERENCES "Dispute"("id") ON DELETE RESTRICT NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "ProviderWebhookEvent" ADD CONSTRAINT "ProviderWebhookEvent_paymentAttemptId_fkey" FOREIGN KEY ("paymentAttemptId") REFERENCES "PaymentAttempt"("id") ON DELETE RESTRICT NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "NotificationOutbox" ADD CONSTRAINT "NotificationOutbox_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "PhoneOtpCode" ADD CONSTRAINT "PhoneOtpCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "PushDeviceToken" ADD CONSTRAINT "PushDeviceToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS "Job_title_trgm_idx" ON "Job" USING GIN ("title" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Job_description_trgm_idx" ON "Job" USING GIN ("description" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Job_location_trgm_idx" ON "Job" USING GIN ("location" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Notification_userId_createdAt_id_idx" ON "Notification" ("userId", "createdAt" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "Chat_updatedAt_id_idx" ON "Chat" ("updatedAt" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "LedgerEntry_journalId_currency_direction_idx" ON "LedgerEntry" ("journalId", "currency", "direction");
