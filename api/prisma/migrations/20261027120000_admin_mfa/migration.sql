ALTER TABLE "User"
  ADD COLUMN "adminMfaSecretEncrypted" TEXT,
  ADD COLUMN "adminMfaEnabledAt" TIMESTAMP(3);

CREATE TABLE "AdminMfaRecoveryCode" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminMfaRecoveryCode_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AdminMfaRecoveryCode_codeHash_key" UNIQUE ("codeHash"),
  CONSTRAINT "AdminMfaRecoveryCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AdminMfaRecoveryCode_userId_usedAt_idx" ON "AdminMfaRecoveryCode"("userId", "usedAt");
