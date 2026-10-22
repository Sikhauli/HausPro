-- DropForeignKey
ALTER TABLE "LedgerEntry" DROP CONSTRAINT "LedgerEntry_escrowId_fkey";

-- DropForeignKey
ALTER TABLE "LedgerEntry" DROP CONSTRAINT "LedgerEntry_jobId_fkey";

-- DropForeignKey
ALTER TABLE "LedgerEntry" DROP CONSTRAINT "LedgerEntry_paymentIntentId_fkey";

-- DropForeignKey
ALTER TABLE "NotificationOutbox" DROP CONSTRAINT "NotificationOutbox_userId_fkey";

-- DropForeignKey
ALTER TABLE "PayoutTransfer" DROP CONSTRAINT "PayoutTransfer_escrowId_fkey";

-- DropForeignKey
ALTER TABLE "PayoutTransfer" DROP CONSTRAINT "PayoutTransfer_jobId_fkey";

-- DropForeignKey
ALTER TABLE "PayoutTransfer" DROP CONSTRAINT "PayoutTransfer_proId_fkey";

-- DropForeignKey
ALTER TABLE "PhoneOtpCode" DROP CONSTRAINT "PhoneOtpCode_userId_fkey";

-- DropForeignKey
ALTER TABLE "ProviderWebhookEvent" DROP CONSTRAINT "ProviderWebhookEvent_paymentAttemptId_fkey";

-- DropForeignKey
ALTER TABLE "PushDeviceToken" DROP CONSTRAINT "PushDeviceToken_userId_fkey";

-- DropForeignKey
ALTER TABLE "RefundTransfer" DROP CONSTRAINT "RefundTransfer_disputeId_fkey";

-- DropForeignKey
ALTER TABLE "RefundTransfer" DROP CONSTRAINT "RefundTransfer_escrowId_fkey";

-- DropForeignKey
ALTER TABLE "RefundTransfer" DROP CONSTRAINT "RefundTransfer_jobId_fkey";

-- DropIndex
DROP INDEX "Chat_updatedAt_id_idx";

-- DropIndex
DROP INDEX "Job_description_trgm_idx";

-- DropIndex
DROP INDEX "Job_location_trgm_idx";

-- DropIndex
DROP INDEX "Job_title_trgm_idx";

-- DropIndex
DROP INDEX "LedgerEntry_journalId_currency_direction_idx";

-- DropIndex
DROP INDEX "Notification_userId_createdAt_id_idx";

-- AlterTable
ALTER TABLE "Quote" ADD COLUMN     "estimatedHours" INTEGER;

-- CreateTable
CREATE TABLE "JobAsset" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'WORK',
    "url" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioItem" (
    "id" TEXT NOT NULL,
    "proId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PortfolioItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "JobAsset_jobId_createdAt_idx" ON "JobAsset"("jobId", "createdAt");

-- CreateIndex
CREATE INDEX "PortfolioItem_proId_createdAt_idx" ON "PortfolioItem"("proId", "createdAt");

-- AddForeignKey
ALTER TABLE "JobAsset" ADD CONSTRAINT "JobAsset_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioItem" ADD CONSTRAINT "PortfolioItem_proId_fkey" FOREIGN KEY ("proId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_paymentIntentId_fkey" FOREIGN KEY ("paymentIntentId") REFERENCES "PaymentIntent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "EscrowTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayoutTransfer" ADD CONSTRAINT "PayoutTransfer_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "EscrowTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayoutTransfer" ADD CONSTRAINT "PayoutTransfer_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayoutTransfer" ADD CONSTRAINT "PayoutTransfer_proId_fkey" FOREIGN KEY ("proId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundTransfer" ADD CONSTRAINT "RefundTransfer_disputeId_fkey" FOREIGN KEY ("disputeId") REFERENCES "Dispute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundTransfer" ADD CONSTRAINT "RefundTransfer_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "EscrowTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundTransfer" ADD CONSTRAINT "RefundTransfer_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationOutbox" ADD CONSTRAINT "NotificationOutbox_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhoneOtpCode" ADD CONSTRAINT "PhoneOtpCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PushDeviceToken" ADD CONSTRAINT "PushDeviceToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderWebhookEvent" ADD CONSTRAINT "ProviderWebhookEvent_paymentAttemptId_fkey" FOREIGN KEY ("paymentAttemptId") REFERENCES "PaymentAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
