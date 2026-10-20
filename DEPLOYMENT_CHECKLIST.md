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
- [x] Regenerate and commit `api/package-lock.json` in CI with package registry access (2026-10-17).
- [x] CI passed `npx prisma validate`, `npx prisma generate`, `npm run build`, and `npm test` (14 suites, 47 tests) on 2026-10-17.
- [ ] Apply migration `20261012180000_financial_ledger_webhooks` in staging after backup and schema review.
- [ ] Set a distinct `UPLOAD_SIGNING_SECRET` of at least 32 characters in production; confirm direct unsigned `/uploads/:filename` requests fail and signed links expire.
- [ ] Configure `PAYMENT_WEBHOOK_SECRET`; validate canonical HMAC event signature, duplicate delivery, altered-payload event ID reuse, payment amount/currency mismatch, and out-of-order success/failure events.
- [ ] Map the real Stitch webhook signature and payload format from current official provider documentation; run provider sandbox tests before setting `STITCH_MODE=real`.
- [ ] Confirm `RELEASED` can only be reached after verified provider payout settlement; payout and refund workflows remain a release blocker until implemented.
- [ ] Verify ledger debits and credits balance by currency and compare ledger totals against provider settlement reports.
- [ ] Verify quote acceptance concurrency, verified-pro quote gate, dispute race handling, and proof submission/review with both roles.
- [ ] Verify a user can only list/revoke their own session families and revoked refresh tokens cannot refresh.
- [x] CI passed mobile `npm ci` and `npm run typecheck` on 2026-10-17. Physical-device smoke tests for the admin ledger, verification previews and active-session screen remain outstanding.

- [ ] Set distinct `BANK_ENCRYPTION_KEY` and document key rotation/re-encryption procedures before enabling payout integration.

- [ ] Verify cancellation is allowed only before payment starts, is idempotent after success, and cannot bypass refund/dispute workflows.


## Money-path safeguards (development candidate)
- [ ] Set a dedicated `BANK_ENCRYPTION_KEY` (never reuse `JWT_SECRET`) before starting the API.
- [ ] Apply migration `20261016120000_money_path_safeguards` and inspect any existing orphan rows before validating `NOT VALID` foreign keys.
- [ ] Test the 48-hour proof-review policy and 72-hour post-confirmation release window against product/legal requirements.
- [ ] Verify a bank-account change requires password re-authentication, notifies old contacts, and blocks payouts for 72 hours.
- [ ] Exercise webhook replay, late payment after cancellation, payment retry, failed payout reconciliation, and concurrent quote submissions in staging.


## Latest automated verification — 2026-10-17

- Workflow: [Quality gates](https://github.com/Sikhauli/HausPro/actions/runs/39007072102)
- Commit: `2ec0f31a96c5d004ab6c16742275c5b6b5d86594`
- API: Prisma validation, Prisma Client generation, Nest build, and all 47 Jest tests passed.
- Mobile: dependency installation and TypeScript typecheck passed.
- The UI/queue hardening work is in the draft Phase 1/2 pull request and has not been merged into `main`.

**Important:** green unit/build checks are not production acceptance. Staging database migrations, real Stitch sandbox/payment webhook tests, payout/refund reconciliation, malware scanning, real notification delivery, backup/restore drills, and physical-device end-to-end tests are still required before launch.


## Phase 3 — financial operations hardening

- [ ] Confirm ambiguous payout submission timeouts remain in NEEDS_REVIEW and are never automatically resubmitted.
- [ ] Confirm ambiguous refund submission timeouts remain in NEEDS_REVIEW and are never automatically resubmitted.
- [ ] Run regression tests for stale SUBMITTING payout/refund recovery and provider event ID payload-hash conflicts.
- [ ] In Stitch sandbox, verify nonce lookup behavior, eventual consistency, webhook event IDs, signed payloads, payout state transitions, refund state transitions, and provider reversal events.
- [ ] Configure an alert for any financial transfer in NEEDS_REVIEW / SETTLED_REVIEW beyond the agreed SLA.
- [ ] Reconcile all existing ambiguous/in-flight records created before this release before enabling payout workers.
- [ ] Have finance approve the unknown-outcome runbook and the manual retry approval process.
- [ ] Complete and sign off docs/PRODUCTION_OPERATIONS_RUNBOOK.md for the target production environment.


## Phase 4 — release pipeline and final code hygiene

- [ ] Configure the GitHub `staging` Environment with required reviewers where appropriate.
- [ ] Add only staging-scoped `STAGING_DATABASE_URL` and `STAGING_HEALTH_URL` secrets.
- [ ] Verify a staging backup and dispatch `.github/workflows/staging-migrate.yml` from the reviewed commit with both explicit confirmations.
- [ ] Run post-migration business smoke tests for register/login/refresh/logout, job creation and quote acceptance, proof upload/review/confirmation/dispute, checkout/webhook, payout/refund reconciliation, notifications and account switching.
- [ ] Complete physical iOS and Android tests on supported OS versions and at least one lower-memory device.
- [ ] Capture accessibility review, cold-start/list-scroll performance measurements, crash reporting verification, release signing, privacy disclosures, and rollback evidence.
- [ ] Run a security review for admin MFA/step-up controls, session revocation, authorization boundaries, upload object access and retention policy.
- [ ] Keep real payout processing disabled until provider sandbox and finance sign-off evidence is attached to release approval.


## Phase 5 — deployed security, resilience, and finance evidence

- [x] Add a production startup guard requiring S3, ClamAV configuration, and a customer-managed S3 KMS key; upload unit tests added (CI verification still required on this commit).
- [x] Add a manually gated, read-only staging S3/KMS configuration audit workflow using GitHub OIDC; no cloud resources are modified.
- [ ] Configure staging GitHub Environment variables `AWS_REGION`, `STAGING_S3_BUCKET`, `STAGING_S3_KMS_KEY_ID` and secret `AWS_STAGING_AUDIT_ROLE_ARN`; configure least-privilege AWS OIDC trust/permissions.
- [ ] Run `.github/workflows/staging-storage-security-audit.yml`; attach run URL/SHA and confirm public access block, non-public policy, SSE-KMS, versioning, lifecycle configuration and KMS automatic rotation.
- [ ] Run authenticated direct-object/unsigned-URL tests, signed URL expiry/traversal tests, EICAR rejection test, clean-file acceptance test, and scanner-outage fail-closed test in staging.
- [ ] Approve the actual retention/deletion durations with the data owner/legal owner; a lifecycle rule existing is not sufficient.
- [ ] Implement and test a versioned BANK_ENCRYPTION_KEY re-encryption/rollback procedure; S3 KMS rotation does not rotate this application key.
- [ ] Configure a monitored alert destination and named on-call owner; send a test alert and record acknowledgement; exercise ledger imbalance, payout NEEDS_REVIEW, webhook mismatch and scanner/backup failure alerts.
- [ ] Record a successful isolated database restore, verify row counts and financial invariants, and attach evidence.
- [ ] Execute application rollback in staging using the previous artifact; test the database forward-fix/restore plan for this migration set.
- [ ] Verify privileged MFA and step-up/re-authentication at the identity layer and for sensitive admin actions; capture successful and denied test evidence. Do not infer MFA from admin role checks.
- [ ] Complete role/ownership authorization matrix for anonymous/client/pro/admin and cross-account access, including refresh-token revocation.
- [ ] Review the latest penetration-test findings; close or formally risk-accept every critical/high finding and attach retest evidence.
- [ ] Obtain original Stitch provider settlement/export records for a defined period; reconcile payments, payouts, fees, refunds and reversals to HausPro ledger journals and bank statement by currency.
- [ ] Finance reviewer signs and timestamps reconciliation; document all exceptions and provider ambiguities. Do not treat a balanced internal ledger as proof of provider settlement.
- [ ] Complete `docs/RELEASE_EVIDENCE_TEMPLATE.md`; no unresolved BLOCKED rows before production release or real payout enablement.
