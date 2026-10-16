# HausPro remediation status

This archive contains implementation changes for the P0, P1, and P2 items from the supplied senior review. **Source syntax was checked, but the full API build, Prisma validation/client generation, automated test suite, and database-backed runtime flows have not been run** because dependency installation could not complete in this environment. Treat this as a development candidate until those checks pass.

## Activity and messaging follow-up (2026-10-16)

- Fixed the Activity tab's empty-feed root cause (`activity.js` called a wrapper method that did not exist), merged audit and legacy activity sources, and added sender/recipient message activity events.
- Restricted new chats to the client and pro on the accepted quote; added serializable creation/send transactions, unread counts, counterpart/job metadata, dispute-aware send enforcement, notification deep links, and completion-time chat deletion.
- The chat composer is hidden when a dispute is active or the chat is closed; server-side sends are rejected as well. See `ACTIVITY_CHAT_REMEDIATION.md` for the full change list and limitations.
- Verification: 218 API/mobile source files passed TypeScript/JavaScript syntax transpilation with zero syntax diagnostics. This is **not** a typecheck; API/mobile builds, Prisma validation/generation, Jest tests, and device/database-backed flows remain unrun because dependencies are unavailable in this environment.

## P0 — money-path safeguards implemented in code

- **Escrow completion/release:** proof-submitted escrow auto-confirms after `ESCROW_PROOF_REVIEW_HOURS` (default 48); payout scheduling respects `autoReleaseAt`/the configured release window, disputes and bank holds block payout, and escrow is only marked released after provider-confirmed payout settlement.
- **Concurrent quote limit:** count-and-create executes at PostgreSQL `SERIALIZABLE` isolation; submitted quotes cannot be silently repriced; concurrent serialization/unique conflicts return a retryable conflict.
- **Payment retry/expiry:** added `PaymentAttempt` rows with unique external references, late/older-attempt success reconciliation, and a 24-hour default expiry for accepted-but-unfunded jobs. Provider ambiguity remains `PROCESSING` for reconciliation instead of being blindly retried.
- **Bank/payout protection:** existing bank-detail changes require current-password re-authentication, profile-name matching where a profile legal name exists, old-contact notification, and a 72-hour payout hold. Payouts blocked specifically by the hold are automatically re-queued after the hold expires if the account/provider configuration is valid.
- **Ledger integrity:** database triggers reject ledger updates/deletes and reject unbalanced journal/currency groups at commit. Payout fee entries balance gross escrow liability against net professional payout plus platform revenue.

## P1 — security, privacy, and functional completeness

- **Implemented:** ZAR-only quote validation to match current checkout/payout support; configurable platform fee (`PLATFORM_FEE_BPS`); high-value dispute resolution dual approval (`ADMIN_DUAL_APPROVAL_THRESHOLD_CENTS`); no-action dispute resolution restoring the original escrow state; corrected dispute status labels; ID front/back upload distinction; per-verification upload count caps; server-side EXIF/XMP/IPTC/text metadata stripping; ClamAV scanning support that must be enabled in production; OTP/upload throttling; atomic verification submission; chat relationship checks and notifications; server-derived support priority and daily ticket cap; privacy copy corrected in the affected screens.
- **Still required:** KMS/HSM envelope encryption and an audited key-rotation/re-encryption process (current encryption uses a dedicated application key and retains a temporary legacy decrypt path for development rows); canonical supported-bank picker/provider bank-name mapping; complete ID/selfie retention/deletion jobs and account deletion; admin TOTP MFA; bank-account ownership verification against a trusted bank/KYC provider; a single source of truth for duplicated verification status fields; and legal review of escrow/funds-holding, FICA/KYC, and POPIA obligations.

## P2 — scale and operational readiness

- **Implemented:** foreign-key relations/constraints for the primary financial, notification, OTP, push-token, and payment-attempt records; PostgreSQL trigram indexes for job search; scheduled ledger-reconciliation snapshots; bounded activity/chat feeds and cursor support for chat messages/notifications; explicit production CORS; configurable request body limits; API Dockerfile; Expo EAS build profiles; CI workflow for build, tests, Prisma validation, mobile typecheck, dependency audit, and secret scanning.
- **Still required:** validate the `NOT VALID` foreign keys after checking for existing orphan rows; convert remaining status-string columns to enums; expose cursor pagination in every relevant mobile list and paginate pro dashboard/earnings data; distributed scheduler locking for multi-replica deployments; Sentry/OpenTelemetry and alerts for payout queue depth, `NEEDS_REVIEW`, webhook failures, outbox dead letters, and unbalanced journals; correlation IDs on all audit writes; automated PITR backups and restore rehearsals; a fully configured lint gate; and provider-backed integration/concurrency tests.

## Environment requirements

- Set a unique `BANK_ENCRYPTION_KEY` of at least 32 characters; do not reuse `JWT_SECRET`. Legacy decryption fallback should be removed after development bank-account ciphertexts have been re-encrypted.
- Before enabling real payouts, explicitly set `STITCH_MODE=real`, `STITCH_PAYOUTS_ENABLED=true`, `STITCH_BANK_ID_MAP_JSON`, `PLATFORM_FEE_BPS`, `ADMIN_DUAL_APPROVAL_THRESHOLD_CENTS`, and the provider credentials/webhook secrets required by `api/src/app.module.ts`.
- Review the fee rate, dual-approval threshold, and auto-confirm/release timing with the product/legal owner before production use.

## Verification performed in this environment

- TypeScript/JavaScript syntax transpilation: 218 source files, zero syntax diagnostics.
- JSON parse checks passed for package manifests and `mobile/eas.json`.
- Migration SQL structural/content assertions passed.
- **Not run:** `npm ci` (network/cache unavailable), `npx prisma validate`, `npx prisma generate`, `npm test`, `npm run build`, mobile `npm run typecheck`, or end-to-end tests. No claim is made that these pass.
