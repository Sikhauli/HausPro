# Money-path hardening (development candidate)

## Implemented in this pass
- Submitted quotes are immutable; new quote count+insert runs in a PostgreSQL SERIALIZABLE transaction. Concurrent serialization/unique conflicts return a retryable 409.
- Accepted-but-unfunded jobs expire after `UNPAID_ACCEPTED_JOB_EXPIRY_HOURS` (default 24h), provided no payment is processing/paid and no escrow exists.
- Proof submission auto-confirms after `ESCROW_PROOF_REVIEW_HOURS` (default 48h) and notifies both parties. Payout remains blocked by disputes, payout holds, currency eligibility, and provider configuration; the existing payout flow only marks released after provider settlement.
- Bank detail updates require current-password re-authentication, must match the profile legal name when present, notify the previously registered contacts, and impose a 72-hour payout hold. A dedicated `BANK_ENCRYPTION_KEY` is mandatory; JWT secret fallback was removed.
- Ledger database triggers reject UPDATE/DELETE and require each journal/currency to balance at transaction commit.
- Payouts calculate a configurable platform fee in basis points, deduct it from the professional payout, and record a balanced PLATFORM_REVENUE journal entry; the rate must be explicitly configured before real payouts are enabled.
- High-value dispute releases, refunds, and no-action closures require a first approval and a second, different administrator above `ADMIN_DUAL_APPROVAL_THRESHOLD_CENTS`.
- Added database constraints for key financial foreign keys (NOT VALID so legacy development rows can be audited without destructive cleanup) and trigram search indexes.
- Verification submission checks ID, selfie, phone, and verified-phone evidence and writes profile/verification state transactionally; ID front/back are stored distinctly, upload counts are capped, and OTP/upload routes are throttled.
- Chat creation requires a real job/quote relationship; message history now returns the newest page with cursor support and sends in-app/push/email notifications through the outbox. Notification history is cursor-paginated; activity earnings/bids are bounded.
- Production CORS must be explicit; request body parsing has a configurable 1 MiB default limit.

## Required environment values
Set a dedicated key before starting the API: `BANK_ENCRYPTION_KEY` must be at least 32 characters and must not equal `JWT_SECRET`. Generate a key using a trusted secret manager or `openssl rand -base64 32`. Preserve it between deployments; rotating it requires an explicit bank-account re-encryption procedure.

Optional policy settings:
- `ESCROW_PROOF_REVIEW_HOURS=48`
- `ESCROW_AUTO_RELEASE_HOURS=72`
- `UNPAID_ACCEPTED_JOB_EXPIRY_HOURS=24`
- `REQUEST_BODY_LIMIT=1mb`
- `PLATFORM_FEE_BPS` (required when `STITCH_PAYOUTS_ENABLED=true`; 0–3000 basis points, chosen by the business owner)
- `ADMIN_DUAL_APPROVAL_THRESHOLD_CENTS` (required when real payouts are enabled; choose the appropriate financial threshold)

## Important boundaries / still needs verification
- Automatic proof confirmation is not legal advice and must be approved by the product/legal policy owner. Dispute controls must remain available before payout submission.
- The payout provider must be configured and its webhook/status reconciliation tested in a staging environment. No code path should mark an escrow released solely because a timer elapsed.
- `NOT VALID` foreign keys protect new writes but do not certify old rows. Run orphan-detection queries and validate each constraint once the development data is clean.
- JPEG EXIF/XMP/IPTC/comment metadata, PNG EXIF/text/time chunks, and WebP EXIF/XMP chunks are stripped before storage. Malware scanning is implemented through ClamAV but must be enabled with `MALWARE_SCAN_MODE=clamd` and a reachable scanner in production.
- The bank name-to-provider bank ID is still configured through `STITCH_BANK_ID_MAP_JSON`; a canonical bank picker and KMS/HSM envelope encryption require provider/product infrastructure not present in this repository.
- Admin TOTP MFA, a complete data-retention deletion worker, complete cursor-pagination UI, distributed scheduler locking, and provider-backed integration tests remain follow-up work.
