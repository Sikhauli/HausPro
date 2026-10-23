# Haus Pro Production Runbook

This runbook is an operational checklist, not evidence that a deployment is production-ready. Complete the checks against the actual target environment and record the result in the release.

## Release gates

1. Confirm the exact commit SHA, image digest, environment, and change owner.
2. Verify CI passed for API build/tests, Prisma validation/generation, and mobile typechecking. A missing status is not a pass.
3. Review every SQL migration. Confirm it is additive or has an approved data-migration and recovery plan. Never run a migration against production from a developer laptop.
4. Verify a recent database backup and that restore has been tested in a non-production environment.
5. Verify required production settings are present without printing their values: database URLs, JWT and bank-encryption keys, upload signing secret, object-storage settings, ClamAV, email/SMS provider configuration, CORS origins, and Stitch webhook configuration.
6. Keep real payouts disabled until provider sandbox tests, webhook signature verification, ledger reconciliation, refund behavior, dual approval, and operational ownership have been signed off.
7. Deploy to staging first, run the acceptance checklist, and observe logs/metrics before production promotion.

## Prisma and schema changes

- Run npx prisma validate and npx prisma generate in the api directory.
- For a disposable/local database, use the team's documented development migration workflow.
- For a release environment, the reviewed deployment image runs prisma migrate deploy before the API process starts.
- Before release, compare migration SQL with the target branch's migration history. Do not apply a migration that drops unrelated indexes or constraints.
- If a migration fails, stop the rollout and preserve the error and database migration state. Do not delete rows from _prisma_migrations or use migrate reset on a shared environment.
- Recovery for a failed migration must follow the reviewed database restore or forward-fix plan. Application rollback does not automatically reverse schema changes.

## Upload incident triage

For a failed job photo, proof photo, verification image, or portfolio image:

1. Capture the UTC timestamp, endpoint, HTTP status, and correlation ID. Do not capture image bytes, auth tokens, or secrets.
2. Search API logs for the same correlation ID. The exception filter logs the internal exception class/stack for server-side diagnosis while keeping internal details out of client responses.
3. Check whether the generated Prisma client was regenerated from the current schema. The API package runs prisma generate before build and development startup.
4. Check migration state and verify the JobAsset and PortfolioItem tables exist if those routes are failing. A missing generated delegate and a missing database table are different failures and need different fixes.
5. Confirm the intended storage mode. If S3_BUCKET is set, the service uses S3; otherwise it writes to UPLOAD_DIR.
6. For S3, verify bucket, region, IAM permissions, endpoint/path-style settings if applicable, and object deletion permissions.
7. For ClamAV mode, verify CLAMD_HOST, CLAMD_PORT, network reachability, scanner health, and stream-size limits. Do not disable malware scanning in production to clear an incident.
8. Verify the image is JPEG, PNG, or WebP, no larger than 8 MiB, and that the actual file signature matches its MIME type.
9. Retry only after the underlying dependency is healthy. Confirm that failed DB persistence did not leave an orphaned object.

## Readiness and health

- /api/health/live indicates the process is alive.
- /api/health/ready checks database connectivity and should gate traffic in the deployment platform.
- A green container healthcheck alone does not prove payment providers, object storage, malware scanning, or notifications are healthy.

## Incident response

- Preserve correlation IDs and relevant redacted logs.
- Never paste access tokens, bank details, private identity images, webhook secrets, or full environment files into tickets.
- For suspected credential exposure, rotate the affected credential and invalidate sessions as appropriate.
- For suspected payment/ledger inconsistency, disable the affected money-moving operation, preserve provider event IDs and ledger records, reconcile before retrying, and require an authorized operator to approve any manual correction.
- Record impact, timeline, root cause, mitigation, data integrity checks, and follow-up tests after recovery.
