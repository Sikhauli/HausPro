# Haus Pro test run — 2026-10-12

## Summary

**Result: partial verification only. Do not deploy this build to production yet.**

The latest Phase 1 archive was extracted and checked. A definite Prisma schema defect was found and fixed during this run: `@@index([journalId, currency])` was attached to `Activity`, where neither field exists. The index now belongs to `LedgerEntry`.

## Checks completed

| Check | Result | Notes |
|---|---|---|
| ZIP integrity | PASS | Archive extracted successfully. |
| JSON configuration parsing | PASS | API/mobile `package.json`, mobile lockfile, `app.json`, and Prettier config parse as valid JSON. |
| TypeScript/JavaScript syntax transpilation | PASS | 214 `.ts`, `.tsx`, `.js`, and `.jsx` source files transpiled with zero syntax diagnostics. This is not a typecheck. |
| Prisma model/index consistency scan | PASS after fix | Every field referenced by `@@index`, `@@unique`, and `@@id` in the schema scan exists on that model. This is not a substitute for `prisma validate`. |
| Environment-file packaging check | PASS | Only `api/.env.example` was present; no actual `.env` file was found in the extracted project. |
| API dependency installation | BLOCKED | `npm install --no-audit --no-fund` timed out after 120 seconds. No successful dependency install. |
| Mobile dependency installation | BLOCKED | `npm ci --ignore-scripts --no-audit --no-fund` timed out after 120 seconds. No successful dependency install. |
| Prisma validation/generation | NOT RUN | Prisma CLI dependencies are not installed. |
| API TypeScript build | NOT RUN | Nest CLI/dependencies are not installed. |
| Jest tests | NOT RUN | Jest/dependencies are not installed. |
| Mobile typecheck | NOT RUN | Local TypeScript and app dependencies are not installed in the project. |
| Database migration execution | NOT RUN | No staging database credentials/connectivity were available in this run. |
| Stitch, SMS, email, push and malware-scan integration tests | NOT RUN | These require configured provider credentials and/or running services. |

## Change made during testing

File: `api/prisma/schema.prisma`

- Removed `@@index([journalId, currency])` from `Activity`.
- Added `@@index([journalId, currency])` to `LedgerEntry`, where both fields exist.

## Important remaining blockers

1. Install dependencies successfully and commit an API `package-lock.json` so builds are reproducible.
2. Run `npx prisma validate` and `npx prisma generate` against the corrected schema.
3. Review all migrations against a disposable PostgreSQL database, then apply them in staging. In particular, check existing duplicate `Job(clientId, clientGeneratedUuid)` values before the uniqueness migration.
4. Run the full API build, Jest suite and mobile typecheck; fix all errors before deployment.
5. Run end-to-end tests for checkout, signed webhooks, duplicate webhook delivery, payout settlement, refund, reversal, dispute hold, reconciliation and scheduled escrow release using the Stitch sandbox.
6. Test private uploads with valid/invalid file signatures and an unavailable malware scanner; production must fail closed when scanning is unavailable.
7. Validate real email/SMS/push delivery and retry/dead-letter behavior using configured test accounts.

## Local commands to finish verification

API:

```bash
cd api
npm install
npx prisma validate
npx prisma generate
npm run build
npm test
```

Mobile:

```bash
cd mobile
npm ci
npm run typecheck
```

Apply migrations only to a backed-up staging database after schema validation and a review of the migration plan.
