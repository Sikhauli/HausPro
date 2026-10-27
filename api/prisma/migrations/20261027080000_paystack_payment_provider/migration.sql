-- Paystack is the checkout provider for new payment intents.
-- Existing rows retain their provider value and are blocked from cross-provider retries.
ALTER TABLE "PaymentIntent" ALTER COLUMN "provider" SET DEFAULT 'paystack';
