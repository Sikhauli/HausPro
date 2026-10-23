-- Restore manually-managed performance indexes dropped by the generated
-- job-assets/portfolio migration. These indexes are not represented in
-- schema.prisma (the trigram indexes require the pg_trgm operator class).
CREATE INDEX IF NOT EXISTS "Chat_updatedAt_id_idx"
  ON "Chat" ("updatedAt" DESC, "id" DESC);

CREATE INDEX IF NOT EXISTS "Job_description_trgm_idx"
  ON "Job" USING GIN ("description" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "Job_location_trgm_idx"
  ON "Job" USING GIN ("location" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "Job_title_trgm_idx"
  ON "Job" USING GIN ("title" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "LedgerEntry_journalId_currency_direction_idx"
  ON "LedgerEntry" ("journalId", "currency", "direction");

CREATE INDEX IF NOT EXISTS "Notification_userId_createdAt_id_idx"
  ON "Notification" ("userId", "createdAt" DESC, "id" DESC);
