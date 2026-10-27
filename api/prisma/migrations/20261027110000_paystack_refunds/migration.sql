-- New refund transfers are Paystack-backed. Existing legacy rows retain their provider for reconciliation.
ALTER TABLE "RefundTransfer" ALTER COLUMN "provider" SET DEFAULT 'paystack';
