-- AlterTable
ALTER TABLE "EscrowTransaction" ADD COLUMN     "autoReleaseAt" TIMESTAMP(3),
ADD COLUMN     "releasedBy" TEXT;
