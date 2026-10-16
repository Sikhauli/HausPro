# Haus Pro — Phase 1 hardening report

Date: 2026-10-12

## Implemented in this pass

### 1. Idempotent job creation
- Removed the fallback idempotency key generated with `Date.now()` and `Math.random()`; clients that provide an `Idempotency-Key` now get deterministic behavior.
- Validated key format and maximum length.
- New requests claim a key before side effects; duplicate in-flight requests receive a conflict instead of running the same operation concurrently.
- Completed requests replay their stored response when the key and request body match; reuse with a different body is rejected.
- Pending records older than 15 minutes can be reclaimed after a crash. The same key is also used as a stable client-generated job key, so a retry returns the original job.
- Added a database unique constraint on `(clientId, clientGeneratedUuid)` and safe recovery when concurrent creates race on that constraint.
- Added unit tests for new keys, replay, body mismatch, in-flight duplicates, malformed keys and concurrent job creation.

### 2. Financial journal-level reconciliation
- Added a shared `journalId` to each ledger entry, grouping both sides of a capture, payout, refund or reversal.
- Added a migration to backfill journal IDs for existing ledger rows and index journal/currency lookups.
- Added admin reconciliation output for unbalanced individual journals, rather than relying only on global debit/credit totals that can hide offsetting errors.
- Updated the admin mobile reconciliation screen to show journal imbalance counts and details.

### 3. Request and deployment hardening
- Correlation IDs are validated and bounded before they are echoed or logged.
- HTTP request logs no longer include query strings, which can contain OTPs, signed URLs or reset tokens.
- Exception logs use the sanitized correlation ID instead of the raw request header.
- Removed direct trust in `X-Forwarded-For` for authentication device metadata; the API uses Express `req.ip`.
- Made trusted reverse-proxy hop count configurable (`TRUST_PROXY_HOPS`, default `0`) instead of hardcoding one trusted proxy.
- Swagger is enabled by default in development and disabled in production.
- Added stricter rate limits to registration, login, refresh and password-reset OTP verification/reset endpoints.

## Files changed

- `api/src/common/idempotency.service.ts`
- `api/src/common/idempotency.service.spec.ts`
- `api/src/jobs/jobs.controller.ts`
- `api/src/jobs/jobs.service.ts`
- `api/src/jobs/jobs.service.spec.ts`
- `api/src/common/correlation.middleware.ts`
- `api/src/common/logging/request-logger.middleware.ts`
- `api/src/common/filters/all-exceptions.filter.ts`
- `api/src/auth/auth.controller.ts`
- `api/src/app.module.ts`
- `api/src/main.ts`
- `api/prisma/schema.prisma`
- `api/prisma/migrations/20261012210000_idempotency_unique_job_key/migration.sql`
- `api/prisma/migrations/20261012213000_ledger_journal_reconciliation/migration.sql`
- `api/src/payments/payments.service.ts`
- `api/src/payments/payout.service.ts`
- `api/src/admin/admin.service.ts`
- `mobile/app/admin/reconciliation.tsx`
- `api/.env.example`

## Verification status

- Parsed 211 non-declaration JavaScript/JSX/TypeScript/TSX source files with the installed TypeScript transpiler: zero syntax diagnostics.
- Parsed the edited JSON configuration files successfully.
- `npm install` timed out, and an offline package-lock generation attempt confirmed the required package metadata is not cached. Therefore, dependency-backed typechecking, Prisma validation/generation, builds and Jest tests could not be run here.

## Before staging deployment

1. Back up PostgreSQL and verify the restore procedure.
2. Check for duplicate `(clientId, clientGeneratedUuid)` pairs before applying the new unique index migration. The migration deliberately fails rather than deleting jobs if duplicates exist.
3. Run `npx prisma validate`, `npx prisma generate`, `npm run build`, and `npm test` after dependencies install.
4. Confirm every ledger write supplies the correct shared `journalId`; verify existing entries were backfilled into paired journals and review any unbalanced journal results.
5. Configure `TRUST_PROXY_HOPS` to the exact trusted proxy topology. Leave `0` when the API is directly exposed; never set a value by guesswork.
6. Keep live payouts disabled until Stitch sandbox scenarios and provider-to-ledger reconciliation pass.
7. Generate and commit `api/package-lock.json` in a network-enabled environment so API dependency installation is reproducible.

## Known limitations

- This pass does not prove the external Stitch GraphQL schema or live webhook payloads are correct; those require official provider docs and sandbox credentials.
- A database migration and TypeScript source changes have not been executed against a staging database in this workspace.
- Full test/build success is not claimed.
