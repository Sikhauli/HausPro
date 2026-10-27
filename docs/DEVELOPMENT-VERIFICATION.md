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
- `PAYSTACK_PAYOUTS_ENABLED=false` by default; sandbox-only enablement is accepted only with `PAYSTACK_MODE=test`.
- `PAYSTACK_ACCOUNT_VALIDATION_ENABLED=false` by default; account verification is test-mode only.
- `PAYSTACK_LIVE_PAYOUTS_ENABLED=false`; live transfers remain hard-disabled.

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

Paystack checkout, South African account-validation primitives, transfer-recipient creation, and a sandbox transfer adapter are implemented. Payout processing is disabled by default; `PAYSTACK_PAYOUTS_ENABLED=true` is accepted only when `PAYSTACK_MODE=test`. Live mode rejects that setting and `PAYSTACK_LIVE_PAYOUTS_ENABLED` is pinned to false. Legacy Stitch flags do not enable transfers.

Do not enable real payments or payouts until:
- Paystack sandbox tests pass with the account's actual Test Mode keys and webhook.
- Payment, escrow, and ledger entries reconcile by reference and currency.
- Refund creation/status callbacks and idempotent settlement are integrated and tested with Paystack.
- Verify a professional's South African payout account in Paystack Test Mode using `GET /api/bank-account/paystack-banks` and `POST /api/bank-account/verify-paystack`. The latter requires the current password and the bank's account-validation identity fields. Identity document numbers are sent to Paystack for that request only and are not stored in HausPro.
- For controlled sandbox payout acceptance, set `PAYSTACK_MODE=test`, `PAYSTACK_ACCOUNT_VALIDATION_ENABLED=true`, and `PAYSTACK_PAYOUTS_ENABLED=true`. Transfers use stable hashed references, compare provider amount/currency before ledger settlement, and reconcile ambiguous outcomes. Live payouts remain disabled.
- Finance and security owners approve the operating model. Paystack transfer availability and supported currencies must be confirmed for the HausPro South African account.

## Private identity uploads and retention

Production config requires an S3-compatible bucket, AWS region, `MALWARE_SCAN_MODE=clamd`, and an upload signing secret. Use a private bucket with public access blocked and least-privilege credentials. The API returns short-lived presigned read URLs (up to 10 minutes); local development URLs are HMAC-signed and expire within the same maximum window. Malware scanning fails closed when the scanner is unavailable.

Reviewed verification assets are eligible for automated deletion after `VERIFICATION_ASSET_RETENTION_DAYS` (default 365; configurable from 30 to 3650 days). Pending-review assets are not purged. If object deletion fails, database references are retained so a later run can retry. The default is an engineering default, not legal advice; set the period only after privacy/legal policy approval. Exercise S3 delete permissions and retention jobs in a non-production bucket before relying on the policy.

## Administrator MFA

Administrator endpoints require MFA in production (ADMIN_MFA_REQUIRED defaults to true). Configure a separate ADMIN_MFA_ENCRYPTION_KEY of at least 32 characters in the secret manager. Enrollment requires the current password; TOTP seeds are encrypted with AES-256-GCM and recovery codes are stored only as bcrypt hashes. After enabling MFA, save the one-time recovery codes securely. The mobile admin screen is /admin/mfa; it stores the five-minute step-up token in device secure storage and attaches X-Admin-MFA-Token to admin API calls. Setup, enable, and verify routes are rate-limited. A recovery-code use consumes that code.

## Distributed scheduled jobs

Scheduled work uses the ScheduledJobLock PostgreSQL lease table. A worker acquires a per-job lease atomically, renews it every 30 seconds, and releases it by owner token. A crashed worker's lease expires after five minutes. This prevents normal duplicate execution across API instances; monitor scheduler.lease_lost, scheduler.heartbeat_failed, and scheduler.release_failed logs. Jobs should remain bounded and idempotent because a prolonged database outage can still outlast a lease.

## External errors and operations alerts

Production configuration requires SENTRY_DSN for sanitized 5xx exception reporting and OPERATIONS_ALERT_WEBHOOK_URL for a Slack-compatible HTTPS incoming webhook. SENTRY_RELEASE is optional but recommended so events can be grouped by deployed revision. The exception filter sends sanitized errors, stack frames, correlation ID, route template, method, and status to Sentry. It does not send request bodies or query strings; message sanitization removes common email, bearer-token, and long-number patterns. Operations alerts contain only the error type, route, status, and correlation ID and are locally deduplicated for five minutes per route/error fingerprint. Configure Sentry alert rules for sustained error rates and verify delivery to the on-call channel in the Sentry/webhook dashboards; the API cannot verify that an external alert rule is enabled.

## Backup and restore rehearsal

The script api/scripts/backup-restore-rehearsal.sh creates an age-encrypted custom-format pg_dump, restores it into a separate disposable database, and compares row counts for core financial and identity tables. It refuses to run without explicit overwrite confirmation, an age recipient/identity, and a target database name containing restore, rehearsal, or test.

Run it only from a secured operator environment with SOURCE_DATABASE_URL, RESTORE_DATABASE_URL, BACKUP_AGE_RECIPIENT, and BACKUP_AGE_IDENTITY_FILE configured, plus ALLOW_RESTORE_DATABASE_OVERWRITE=I_UNDERSTAND. The target is destructive. Never restore production PII into an unapproved developer database. A successful script run is a rehearsal, not a guarantee of recovery-point or recovery-time objectives; schedule periodic rehearsals and retain encrypted backups according to the approved policy.

## Capacity/load testing

The k6-load-test.mjs script is an opt-in staged load test for an explicitly approved target. It requires LOAD_TEST_APPROVED=true, defaults to 1,000 virtual users, caps at 10,000, and checks initial thresholds of less than 1% failed requests, p95 below 500 ms, and p99 below 1.5 seconds. These are starting thresholds, not measured HausPro capacity guarantees. Run only in an approved non-production environment with capacity monitoring enabled, and increase MAX_VUS gradually. One million registered accounts is not the same as one million concurrent requests; define expected peak concurrency and read/write mix before capacity sign-off.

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

- No real Paystack sandbox transaction/refund has been executed from this workspace; credentials and a reachable development webhook are still required.
- No real Paystack sandbox transaction, refund, or transfer has been executed from this workspace; credentials and a reachable development webhook are still required. Live payouts remain hard-disabled.
- The encrypted backup/restore rehearsal is configured to run monthly on the default branch after merge, and runs on this development branch when its workflow or rehearsal script changes. It uses a disposable test database and ephemeral encryption identity; production restore rehearsal still requires an operator-controlled disposable target and protected age identity.
- Sentry and operations-webhook integrations are implemented but require production endpoints and a verified external alert-delivery test.
- Backup/restore and k6 load-test scripts are added but have not been run against real infrastructure.
- Full mobile-device E2E, deep-link, offline/network-failure, and high-concurrency capacity testing still require an approved environment and device/provider access.
- No staging or production deployment has been performed. to this code change, so no real sandbox transaction has been claimed as executed.
