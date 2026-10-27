# HausPro development verification and release gates

This checklist applies to branch `base44/setup-3022c47c`. Staging deployment remains disabled.

## Automated CI gates

The GitHub Actions workflow runs these checks against an isolated PostgreSQL 16 service:

1. `npm ci` in `api/`.
2. `npx prisma validate` with both `DATABASE_URL` and `DIRECT_URL`.
3. `npm run build` (includes Prisma Client generation).
4. `npx prisma migrate deploy` against an empty test database.
5. `npm test` (Jest unit/safety tests).
6. Static performance script syntax check.
7. Mobile TypeScript check and Expo Router static route audit.

A green typecheck is not equivalent to an end-to-end flow test. Review the Actions run and test logs before marking the release candidate verified.

## Paystack sandbox checkout

The checkout provider is Paystack. Do not configure Stitch for checkout.

For local development, keep:
- `PAYSTACK_MODE=mock` for isolated tests, or `PAYSTACK_MODE=test` for Paystack's sandbox.
- `PAYSTACK_SECRET_KEY=sk_test_...` in a local ignored `.env` or secret manager only.
- `PAYSTACK_CALLBACK_URL` set to a controlled HTTPS callback URL (use a local HTTPS tunnel only for local testing).
- `PAYMENT_WEBHOOK_SECRET` set to a separate random value of at least 32 characters for internal canonical-event signing.
- `PAYSTACK_LIVE_PAYMENTS_ENABLED=false`.
- `PAYSTACK_PAYOUTS_ENABLED=false`.

Register the API webhook URL `https://<development-api-host>/api/payments/webhooks/paystack` in Paystack Test Mode. Paystack sends `x-paystack-signature`; the API verifies it using HMAC-SHA512 over the exact raw request body. For `charge.success`, the API also calls Paystack's transaction verification endpoint and checks reference, amount in minor units, currency, and success status before funding escrow. Do not treat the browser redirect as proof of payment.

Test these cases in sandbox:
- Initialize a payment from an accepted quote and verify the server-derived amount.
- Reuse the same idempotency key; confirm the response is stable and no duplicate payment attempt is created.
- Deliver the same signed webhook twice; confirm the ledger remains balanced and escrow is funded once.
- Deliver an invalid signature, wrong amount/currency/reference, and a success for an older attempt; confirm no unsafe release occurs.
- Simulate a timeout after initialization; confirm the payment remains processing and reconciliation verifies the reference before state changes.
- Confirm failed/abandoned transactions do not fund escrow.

The API must have network access to Paystack for sandbox checkout, verification, and webhooks. CI intentionally does not contact Paystack or require real credentials.

## Financial controls

Paystack checkout is implemented; Paystack transfers/payouts are not implemented in this release. The payout worker is explicitly gated by `PAYSTACK_PAYOUTS_ENABLED`, and config validation only permits it to remain false. Legacy Stitch environment flags must not enable payouts.

Do not enable real payments or payouts until:
- Paystack sandbox tests pass with the account's actual Test Mode keys and webhook.
- Payment, escrow, and ledger entries reconcile by reference and currency.
- Refund creation/status callbacks and idempotent settlement are integrated and tested with Paystack.
- Transfer recipient/account verification, dual approval, transfer submission, and payout reconciliation have a provider-supported implementation.
- Finance and security owners approve the operating model. Paystack transfer availability and supported currencies must be confirmed for the HausPro South African account.

## Private identity uploads and retention

Production config requires an S3-compatible bucket, AWS region, `MALWARE_SCAN_MODE=clamd`, and an upload signing secret. Use a private bucket with public access blocked and least-privilege credentials. The API returns short-lived presigned read URLs (up to 10 minutes); local development URLs are HMAC-signed and expire within the same maximum window. Malware scanning fails closed when the scanner is unavailable.

Reviewed verification assets are eligible for automated deletion after `VERIFICATION_ASSET_RETENTION_DAYS` (default 365; configurable from 30 to 3650 days). Pending-review assets are not purged. If object deletion fails, database references are retained so a later run can retry. The default is an engineering default, not legal advice; set the period only after privacy/legal policy approval. Exercise S3 delete permissions and retention jobs in a non-production bucket before relying on the policy.

## Manual end-to-end acceptance

Use a dedicated test database and test accounts. Never run destructive acceptance tests against production data.

1. Register client and professional accounts; login; rotate refresh tokens; logout; verify the revoked refresh token cannot be reused.
2. Complete professional verification and verify the role/verification authorization rules.
3. Create a job as the client, submit a quote as a verified professional, and accept that quote as the client.
4. Initialize Paystack sandbox checkout, pay using Paystack test details, and verify the signed webhook + server-side transaction verification fund escrow once.
5. Upload proof as the professional; verify only authorized parties can retrieve signed URLs and that expired URLs stop working.
6. Open a dispute as a job participant; confirm escrow payout remains blocked while the dispute is open.
7. Attempt each flow with the wrong role, wrong owner, expired token, malformed ID, duplicate idempotency key, network timeout, and duplicate webhook.
8. Confirm logs contain correlation IDs and durations but never credentials, raw bank details, OTPs, or raw webhook payloads.
9. Verify a reviewed test identity record older than the configured retention window is purged and that failed storage deletion leaves its DB references intact.

## Known release blockers not solved by the automated checks

- Administrator MFA/step-up authentication is not yet implemented.
- Paystack refund workflow and payout/transfer reconciliation remain disabled/unimplemented.
- Distributed locking for scheduled jobs and external error-tracking/alert delivery still need production-grade implementation and operational configuration.
- Automated database backup/restore rehearsal and mobile-device E2E/deep-link/network-failure suites require environment/device access.
- No live Paystack credentials or hosted development webhook were available to this code change, so no real sandbox transaction has been claimed as executed.
