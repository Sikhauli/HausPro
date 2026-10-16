# Deployment Checklist

- [ ] Install dependencies in API and mobile
- [ ] `npx prisma validate`
- [ ] `npx prisma generate`
- [ ] Review migration SQL
- [ ] Database backup completed
- [ ] Apply migration
- [ ] API unit/integration tests pass
- [ ] Mobile typecheck passes
- [ ] Production CORS allowlist configured
- [ ] JWT secret is production-grade and secret-managed
- [ ] Provider credentials configured
- [ ] Private upload storage configured
- [ ] Health probes configured
- [ ] Centralized logs configured
- [ ] Alerting configured
- [ ] Crash reporting configured
- [ ] Android release signing configured
- [ ] iOS signing/provisioning configured
- [ ] Privacy policy and terms URLs configured
- [ ] Store permission strings reviewed
- [ ] E2E smoke tests pass on physical iOS/Android devices
- [ ] Rollback artifact identified

## Follow-up migration and acceptance checks
- [ ] Run `npx prisma validate` and `npx prisma generate` after pulling the support/preferences/dispute-review schema changes.
- [ ] Review and apply migration `20261012150000_support_center` in staging; verify support ticket, message, notification preference, and dispute reviewNote columns exist.
- [ ] Run API unit tests including support ownership, closed-ticket replies, and verified-phone SMS preference checks.
- [ ] Verify a client cannot read or reply to another user's support ticket; verify an admin can reply through the support queue.
- [ ] Verify only OPEN disputes can be moved to UNDER_REVIEW and the action creates an audit event; verify no payment/escrow state changes occur.
- [ ] Verify SMS preference cannot be enabled before phone verification.
- [ ] Run Expo typecheck and test the support flow, notification preference toggles, sign-out, and settings navigation on iOS and Android.
- [ ] Configure and test actual notification delivery providers before promising push/email/SMS delivery.

## Enterprise-priority pass
- [ ] Generate and commit `api/package-lock.json` in an environment with package registry access.
- [ ] Run `npx prisma validate`, `npx prisma generate`, `npm run build`, and `npm test` after installing API dependencies.
- [ ] Apply migration `20261012180000_financial_ledger_webhooks` in staging after backup and schema review.
- [ ] Set a distinct `UPLOAD_SIGNING_SECRET` of at least 32 characters in production; confirm direct unsigned `/uploads/:filename` requests fail and signed links expire.
- [ ] Configure `PAYMENT_WEBHOOK_SECRET`; validate canonical HMAC event signature, duplicate delivery, altered-payload event ID reuse, payment amount/currency mismatch, and out-of-order success/failure events.
- [ ] Map the real Stitch webhook signature and payload format from current official provider documentation; run provider sandbox tests before setting `STITCH_MODE=real`.
- [ ] Confirm `RELEASED` can only be reached after verified provider payout settlement; payout and refund workflows remain a release blocker until implemented.
- [ ] Verify ledger debits and credits balance by currency and compare ledger totals against provider settlement reports.
- [ ] Verify quote acceptance concurrency, verified-pro quote gate, dispute race handling, and proof submission/review with both roles.
- [ ] Verify a user can only list/revoke their own session families and revoked refresh tokens cannot refresh.
- [ ] Run mobile `npm ci && npm run typecheck`; test the admin ledger, verification previews and active-session screen on device.

- [ ] Set distinct `BANK_ENCRYPTION_KEY` and document key rotation/re-encryption procedures before enabling payout integration.

- [ ] Verify cancellation is allowed only before payment starts, is idempotent after success, and cannot bypass refund/dispute workflows.


## Money-path safeguards (development candidate)
- [ ] Set a dedicated `BANK_ENCRYPTION_KEY` (never reuse `JWT_SECRET`) before starting the API.
- [ ] Apply migration `20261016120000_money_path_safeguards` and inspect any existing orphan rows before validating `NOT VALID` foreign keys.
- [ ] Test the 48-hour proof-review policy and 72-hour post-confirmation release window against product/legal requirements.
- [ ] Verify a bank-account change requires password re-authentication, notifies old contacts, and blocks payouts for 72 hours.
- [ ] Exercise webhook replay, late payment after cancellation, payment retry, failed payout reconciliation, and concurrent quote submissions in staging.
