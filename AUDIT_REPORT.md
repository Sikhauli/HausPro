# Haus Pro enterprise priority implementation

**Status:** source implementation pass completed; full dependency-backed build and sandbox verification are still required. The existing mobile design was retained.

## Implemented in this pass

### Stitch payments, payouts, refunds and reconciliation
- Added an OAuth client-credentials Stitch GraphQL adapter for Pay By Bank checkout, disbursements and refunds.
- Added `STITCH_MODE=real` production enforcement. Production cannot start in mock payment mode.
- Added Svix webhook signature verification against the raw request body.
- Added provider webhook deduplication and processing state, payload hashes, failure tracking, and unmatched-event audit records.
- Added recovery polling for pending payment requests, payout status by nonce and refund status by nonce. An ambiguous provider timeout is reconciled before a retry can create a second transfer.
- Added payout transfer records with stable nonces, bounded retries, manual retry only for provider-confirmed failure/configuration-blocked transfers, and a separate needs-review state for ambiguous outcomes.
- Added delayed escrow auto-release scheduling. `RELEASED` is only written after a provider-confirmed completed disbursement.
- Added provider-confirmed payout reversal handling and reversing ledger entries.
- Added admin dispute resolution by payout release or refund. Disputes remain open until the provider confirms the financial outcome.
- Added a provider reconciliation API and admin screen showing failed/blocked/ambiguous payouts, refunds, stale payments, unmatched provider events and global ledger balances by currency.
- Added client payment history, professional payout history and refund status screens.

### Job and financial state integrity
- Added `PAYOUT_PENDING` and `PAYOUT_REVERSED` escrow states.
- Payout creation and escrow claiming are transactional, preventing two workers from claiming the same confirmed escrow.
- Prevented dispute/refund resolution from racing with an in-flight or ambiguous payout.
- Added stable ledger entries for provider-confirmed payouts, refunds and reversals.
- Added a safe manual retry route for provider-confirmed failed payouts; ambiguous outcomes cannot be retried with a new nonce.

### Private uploads and malware scanning
- Added private S3-compatible object storage and short-lived presigned object URLs.
- Production startup requires S3 configuration and ClamAV scanning; upload requests fail closed if scanning is disabled or unavailable.
- Kept local disk storage for development only; local file reads require a short-lived HMAC-signed URL.
- Updated all proof/verification asset signing call sites to await async presigned URLs.

### OTP, email, SMS and push delivery
- Phone verification uses cryptographically generated six-digit codes, bcrypt-hashed at rest, ten-minute expiry, five attempt limit, cooldown and per-user request cap.
- Password-reset OTPs are delivered through Resend; phone OTPs use Twilio SMS.
- Added Expo push-token registration, device removal on logout, and a notification outbox with retries/backoff and dead-letter state.
- Lifecycle notifications are queued for payment funded/failed, proof submitted, client confirmation, payout settlement, payout reversal and refund settlement.
- Added cleanup for expired phone OTP records and old completed/dead outbox entries.

### Bank-account safety
- Added an account type field (`current`, `savings`, `transmission`) and a confirmation timestamp.
- Existing bank accounts are not automatically paid out after migration until the professional confirms their account type.
- The mobile bank-account form can update other details without re-sending the masked account number; a new account number is encrypted before storage.
- Stitch bank-name mapping is normalized case-insensitively; unknown mappings block the payout instead of guessing.

## Files and modules added/changed

- `api/src/payments/stitch.service.ts`
- `api/src/payments/payments.webhook.controller.ts`
- `api/src/payments/payout.service.ts`
- `api/src/payments/payments.service.ts`
- `api/src/delivery/delivery.service.ts`
- `api/src/delivery/delivery.module.ts`
- `api/src/uploads/uploads.service.ts`
- `api/src/verification/verification.service.ts`
- `api/src/bank/bank.service.ts`
- `api/src/bank/bank.controller.ts`
- `api/src/notifications/notifications.controller.ts`
- `api/src/notifications/notifications.service.ts`
- `api/src/admin/admin.service.ts`
- `api/src/admin/admin.controller.ts`
- `api/prisma/schema.prisma`
- `api/prisma/migrations/20261012193000_enterprise_delivery_payouts/migration.sql`
- `mobile/app/settings/transactions.tsx`
- `mobile/app/admin/reconciliation.tsx`
- `mobile/app/_layout.js`
- `mobile/src/providers/AuthProvider.js`
- `mobile/src/core/api/client.ts`
- `mobile/app/(tabs-pro)/bank-account.js`
- `mobile/app/admin/reports.tsx`
- `mobile/app/settings/payments.tsx`

Additional test coverage was added for Stitch safety gates and the payout-disabled guard. Existing Auth and Payment service tests were updated for the new delivery-service dependency.

## Required configuration

See `api/.env.example` and `ENTERPRISE_INTEGRATION.md`.

- Stitch: `STITCH_MODE=real`, client ID/secret, allowlisted HTTPS redirect URI, `STITCH_WEBHOOK_SECRET` (Svix signing secret), and a separate `PAYMENT_WEBHOOK_SECRET` for internal canonical-event verification.
- Payouts: keep `STITCH_PAYOUTS_ENABLED=false` until Stitch sandbox tests pass, bank IDs and account types are validated, and the account has payout permissions. Then configure `STITCH_BANK_ID_MAP_JSON` and enable explicitly.
- Storage: private S3 bucket, IAM permissions, `AWS_REGION`, `S3_BUCKET`, `MALWARE_SCAN_MODE=clamd`, and a reachable ClamAV daemon.
- Delivery: Resend API key/sender, Twilio account/auth token/from number, and an Expo/EAS project UUID (`expo.extra.eas.projectId`) for push-token registration.
- Preserve the existing bank-encryption key when deploying. Do not rotate it without a migration to re-encrypt stored bank account numbers.

## Verification performed

- Parsed **212** JavaScript, JSX, TypeScript and TSX source files: **0 syntax errors**.
- Validated the edited JSON files (`api/package.json`, `mobile/package.json`, `mobile/app.json`).
- Checked ZIP integrity before packaging.

## Verification not completed

Dependency installation timed out in this workspace. Therefore, I could not honestly claim a successful NestJS build, Prisma schema validation/generation, Jest run, or Expo typecheck. The Prisma migration and provider GraphQL calls must be validated in staging, with the actual Stitch sandbox schema and credentials, before production.

## Staging acceptance checklist

1. Run `npm install`, `npx prisma validate`, `npx prisma generate`, `npm run build` and `npm test` in `api/`.
2. Run `npm ci` and `npm run typecheck` in `mobile/`.
3. Back up staging PostgreSQL; deploy the migration; verify all existing bank accounts are unconfirmed for payout until the user confirms account type.
4. Test a successful and failed Stitch checkout, a delayed webhook, duplicate webhook delivery, invalid signature, unknown event, and provider query reconciliation after webhook delivery is suppressed.
5. Test payout pending/submitted/completed/error/paused/reversed states; prove that an ambiguous timeout does not create a second payout; test manual retry only after provider-confirmed failure.
6. Test full refund success/error/paused and ensure the dispute remains open until verified refund settlement.
7. Test client confirmation, dispute-before-release, automatic release delay, and a dispute release/refund decision.
8. Test unauthorized cross-user access, invalid session revocation, OTP expiry/attempt limits, E.164 validation, and email/SMS provider failures.
9. Test S3 objects are private, signed URLs expire, invalid image signatures are rejected, ClamAV detections are rejected, and scanner outage fails closed.
10. Test push delivery, invalid-token cleanup, logout token revocation, notification preferences and outbox retry/dead-letter behavior.
11. Reconcile every sandbox transaction against the Stitch dashboard and ledger before enabling live payouts.

**Do not enable live payouts until the above staging tests pass and a finance operator has verified the ledger and bank-ID mapping.**

## Remaining production blockers

- The actual Stitch sandbox credentials, merchant ID (if required by the account), allowlisted redirect URL, webhook subscription and provider bank-ID mapping must be supplied by the project owner. No real-money transaction was executed from this workspace.
- The Expo/EAS project UUID must be configured for push token registration.
- A private S3 bucket and ClamAV service must be provisioned and tested in the deployment environment.
- `api/package-lock.json` was not generated because dependency installation timed out in this workspace. Run `npm install` in `api/`, review the resolved versions and commit the resulting lockfile before enabling `npm ci` in CI.
- The Prisma migration, Stitch GraphQL queries and signed webhook payloads have not been validated against the live sandbox schema. Do not enable payouts before the staging acceptance checklist passes.

---

## Follow-up hardening pass (2026-10-12)

See `PHASE1_HARDENING_REPORT.md` for the latest changes made after this report. That pass adds deterministic idempotent job creation, a database uniqueness guard, journal-level ledger reconciliation, sanitized request logging, configurable proxy trust, production Swagger disablement and tighter authentication rate limits. The same report documents verification limitations and the additional migrations that must be tested in staging.
