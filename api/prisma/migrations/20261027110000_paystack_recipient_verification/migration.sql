-- Persist provider recipient metadata and verification outcome; never store identity-document numbers.
ALTER TABLE "BankAccount"
  ADD COLUMN "paystackBankCode" TEXT,
  ADD COLUMN "paystackRecipientCode" TEXT,
  ADD COLUMN "paystackAccountVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "paystackAccountVerifiedName" TEXT;
CREATE UNIQUE INDEX "BankAccount_paystackRecipientCode_key" ON "BankAccount"("paystackRecipientCode");
