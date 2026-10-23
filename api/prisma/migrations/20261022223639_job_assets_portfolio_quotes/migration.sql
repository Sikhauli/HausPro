-- Add only the schema changes introduced by this feature.
-- Do not rebuild unrelated ledger, notification, chat, or payment constraints/indexes.
-- Those objects are managed by earlier migrations and may include hand-created indexes
-- (including trigram indexes) that Prisma cannot represent in schema.prisma.

ALTER TABLE "Quote" ADD COLUMN "estimatedHours" INTEGER;

CREATE TABLE "JobAsset" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'WORK',
    "url" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JobAsset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PortfolioItem" (
    "id" TEXT NOT NULL,
    "proId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PortfolioItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "JobAsset_jobId_createdAt_idx" ON "JobAsset"("jobId", "createdAt");
CREATE INDEX "PortfolioItem_proId_createdAt_idx" ON "PortfolioItem"("proId", "createdAt");

ALTER TABLE "JobAsset"
    ADD CONSTRAINT "JobAsset_jobId_fkey"
    FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PortfolioItem"
    ADD CONSTRAINT "PortfolioItem_proId_fkey"
    FOREIGN KEY ("proId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
