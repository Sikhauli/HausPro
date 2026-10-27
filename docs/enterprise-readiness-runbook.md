# HausPro Enterprise Readiness and Scale Runbook

This runbook distinguishes code-level safeguards from production evidence. A green CI run proves the repository builds and its automated checks pass; it does **not** prove a million-user capacity target or successful live provider settlement.

## Current automated verification

The CI workflow on `base44/setup-3022c47c` validates Prisma, builds the API, applies migrations to a disposable PostgreSQL instance, runs Jest (including the HTTP/PostgreSQL marketplace lifecycle when `E2E_ENABLED=true`), type-checks the mobile app, validates Expo routes, and exports Android/iOS JavaScript bundles.

## Implemented controls to verify in staging

- Administrator TOTP MFA, one-time recovery codes, short-lived MFA tokens, and an admin mobile MFA screen.
- Paystack checkout initialization, raw-body signature validation, provider-side transaction verification, refund handling, payout state handling, and reconciliation code.
- Payout transfers are disabled unless explicitly enabled for Paystack test mode. Live payouts remain hard-disabled.
- PostgreSQL-backed distributed cron leases, notification outbox processing, append-only ledger entries, idempotency keys, and reconciliation snapshots.
- Sentry-compatible error reporting, sanitized operations alerts, health/live and health/ready endpoints, private uploads, production malware scanning configuration, and an encrypted backup/restore rehearsal script.
- Scheduled ledger reconciliation now performs aggregation in PostgreSQL and limits detailed journal diagnostics; payout/refund settlement uses conditional state transitions to reduce duplicate/concurrent settlement races.

## Required production launch gates

Do not enable live payments or payouts until every relevant gate has evidence attached to the release.

1. **Environment and secrets**
   - Set `NODE_ENV=production`, a canonical HTTPS `EXPO_PUBLIC_API_URL` ending in `/api`, strict `CORS_ORIGINS`, database URLs, JWT/encryption secrets, private S3 storage, reachable ClamAV, email/SMS provider credentials, Sentry DSN, and operations-alert webhook.
   - Keep provider secrets in the deployment secret manager; never commit them or place secret keys in mobile variables.
   - Configure a pooled PostgreSQL URL for application traffic and a direct URL for migrations where the database provider requires that separation.
   - `REDIS_URL` is now required in production. Configure a shared Redis service with TLS (`rediss://`) and authentication; the sensitive-route rate limiter uses atomic Redis counters across API replicas. Do not use a process-local fallback in production. Monitor Redis availability because protected auth, financial, and admin mutations return `503` if the shared limiter is unavailable.

2. **Paystack sandbox acceptance**
   - Use a Paystack **test** secret key and a public HTTPS staging API/webhook endpoint.
   - Complete a hosted checkout with a test customer; verify callback behavior and the signed webhook using the original raw request body.
   - Verify amount, currency, reference, idempotent duplicate delivery, invalid signatures, out-of-order events, provider timeouts, and reconciliation of ambiguous states.
   - Exercise a sandbox refund and, only if the account supports test transfers/recipient verification, a sandbox payout. Confirm ledger journals balance and that provider mismatches go to finance review.
   - Never treat a browser redirect as proof of payment. Provider verification/webhooks remain authoritative.

3. **Administrator security**
   - Enforce `ADMIN_MFA_REQUIRED=true` in production and `ADMIN_MFA_ENCRYPTION_KEY` in the secret manager.
   - Enroll at least two separately controlled administrators, store recovery codes in an approved password manager, test expired MFA tokens, and confirm recovery codes cannot be reused.
   - Review role changes, dispute resolution, refunds, and payout retries in the audit log. Keep the two-administrator financial approval policy enabled.

4. **Recovery and operations**
   - Run `api/scripts/backup-restore-rehearsal.sh` against a real source and a separate disposable restore database with encrypted backup keys. Verify row counts and application-level reads after restore; syntax checks alone are not a restore rehearsal.
   - Confirm alerts arrive at the real operations destination and that Sentry events have the correct environment/release and no credentials or personal data.
   - Exercise worker restarts, expired scheduler leases, database failover, provider timeouts, and notification retries.
   - Define and test RPO/RTO, on-call ownership, rollback procedures, and a documented payment-reconciliation process.

## Capacity plan: one million registered users is not one million concurrent requests

Do not publish a capacity claim from unit tests or from the current CI bundle exports. Capacity must be measured against the intended deployment, database tier, region, data distribution, and workload.

1. Start with a production-like staging environment and realistic anonymized data. Keep load testing off production unless a separately approved production test plan exists.
2. Run the guarded k6 script in `api/scripts/k6-load-test.mjs` against `/api/health/ready` first, then authenticated read endpoints, then controlled write/checkout workloads. The script caps virtual users at 10,000 and enforces latency/error thresholds; it is a load-test tool, not evidence that 10,000 VUs or one million concurrent users are already supported.
3. Ramp gradually (50, 250, 1,000, then larger approved stages) while collecting p50/p95/p99 latency, error rates, throughput, CPU/memory, event-loop delay, PostgreSQL connection saturation, slow queries, lock waits, cache hit rate, and queue/outbox lag.
4. Set a database connection budget before increasing API replicas. Use connection pooling, statement/query timeouts, indexes justified by query plans, and bounded pagination. Do not multiply API replicas without accounting for the aggregate database connection count.
5. Verify all shared throttling and job coordination are genuinely distributed across instances. A per-process limiter is not a global abuse-control boundary; enforce a shared gateway/edge limit or a proven distributed storage adapter before a multi-instance public launch.
6. Scale asynchronous notifications, provider reconciliation, image scanning, and other long-running work independently from HTTP traffic. Apply bounded concurrency, retry backoff, idempotency, dead-letter/review queues, and observable queue age.
7. Only claim a capacity target after repeatable load tests meet agreed SLOs with headroom, no unbalanced ledger journals, no duplicate settlement, no dropped outbox events, and a successful recovery drill.

## External dependencies still needed for final acceptance

CI now runs CodeQL and dependency audits; the first audit surfaced existing high-severity advisories in both API and mobile dependency trees that must be remediated before release. The real Paystack sandbox run requires test credentials and a reachable staging API. Production launch also requires the deployment-specific database/Redis/object-storage/ClamAV/email/SMS/Sentry/alert configuration, a successful encrypted restore rehearsal, and measured load-test results. Live payouts remain disabled until provider verification, reconciliation, finance approval, and release controls have passed acceptance.
