-- Add a shared journal identifier so reconciliation can detect imbalanced
-- individual financial events, not merely compare global debit and credit totals.
ALTER TABLE "LedgerEntry" ADD COLUMN "journalId" TEXT;

UPDATE "LedgerEntry"
SET "journalId" = regexp_replace(
  "idempotencyKey",
  ':(provider-clearing|escrow-liability|liability|clearing)$',
  ''
)
WHERE "journalId" IS NULL;

-- Every existing entry must belong to a journal. This fallback only applies to
-- historical keys that do not use the known paired suffix convention.
UPDATE "LedgerEntry" SET "journalId" = "idempotencyKey" WHERE "journalId" IS NULL;
ALTER TABLE "LedgerEntry" ALTER COLUMN "journalId" SET NOT NULL;
CREATE INDEX "LedgerEntry_journalId_currency_idx" ON "LedgerEntry"("journalId", "currency");
