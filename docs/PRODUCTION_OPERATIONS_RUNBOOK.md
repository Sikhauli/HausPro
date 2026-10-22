# HausPro Production Operations Runbook

This runbook is an operational control document, not evidence that a control is already deployed. Production activation remains blocked until each item is evidenced in the target environment and signed off by the service owner.

## 1. Release gates

Do not enable real-money processing or mark a release production-ready until all of the following are true:

- [ ] API and mobile quality gates pass on the exact release commit.
- [ ] Prisma migration SQL is reviewed, a verified backup exists, and the migration has been exercised in staging.
- [ ] Restore from backup has been demonstrated in an isolated environment.
- [ ] Stitch webhook signing, event payload mapping, duplicate delivery, replay, out-of-order events, amount/currency checks, payout and refund states are verified against current provider documentation and sandbox events.
- [ ] A finance owner has reconciled provider settlements against HausPro ledger journals for each supported currency.
- [ ] Private storage, short-lived signed reads, upload limits, file-type checks and fail-closed malware scanning have been tested.
- [ ] Email/SMS/push delivery has been tested using production-equivalent provider configuration and a real device.
- [ ] On-call ownership, alert destinations, rollback artifact and incident contacts are documented.
- [ ] Android/iOS release signing, privacy disclosures, permissions and store builds have been reviewed.

## 1A. Staging migration workflow

The repository includes `.github/workflows/staging-migrate.yml`. It is a manually triggered staging-only migration workflow; it does not deploy application code or target production.

Before running it:

1. Configure a GitHub Environment named `staging`.
2. Add `STAGING_DATABASE_URL` scoped to that environment, pointing only to the staging database.
3. Add `STAGING_HEALTH_URL` scoped to that environment, pointing to the staging API's `/api/health/ready` endpoint.
4. Configure required reviewers for the staging environment if approval is required by your release policy.
5. Take and verify a staging backup, then manually dispatch the workflow from the reviewed commit with both confirmation inputs enabled.
6. Review the migration and readiness logs. A successful readiness response proves only that the endpoint returned ready; run business-flow smoke tests separately.

Do not put production credentials in the staging environment. The workflow intentionally fails when required secrets are missing and will not run unless both backup and migration confirmations are checked.

## 1B. Staging object-storage security audit

The repository includes `.github/workflows/staging-storage-security-audit.yml`. It is manually triggered, requires an explicit confirmation input, and is scoped to the GitHub `staging` environment. It performs read-only checks of the staging S3 bucket public-access block, bucket policy public status, default SSE-KMS encryption, versioning, lifecycle-rule presence, and customer-managed KMS key state/automatic rotation. It does not change cloud resources.

Before running it:

1. Configure GitHub Environment `staging` with required reviewers as appropriate.
2. Add secret `AWS_STAGING_AUDIT_ROLE_ARN` for a dedicated read-only AWS role. Configure the AWS IAM trust policy for GitHub OIDC and this repository/environment; do not store long-lived AWS access keys in GitHub.
3. Add environment variables `AWS_REGION`, `STAGING_S3_BUCKET`, and `STAGING_S3_KMS_KEY_ID`.
4. Grant only the read permissions required by the workflow: S3 public-access-block, bucket-policy-status, bucket-encryption, bucket-versioning, lifecycle configuration, and KMS describe-key/rotation status.
5. Dispatch the workflow from the reviewed candidate commit with the confirmation enabled, then attach its run URL and SHA to `docs/RELEASE_EVIDENCE_TEMPLATE.md`.

A passing audit confirms configuration settings only. It does not prove object-level authorization, actual malware detection, retention-policy suitability, application bank-key rotation, alert delivery, backup restoration, rollback, MFA/step-up, penetration-test closure, or provider settlement. The lifecycle rule must be reviewed by the data owner against the approved retention schedule.

Production startup now requires S3 storage, ClamAV scanning configuration, and a customer-managed S3 KMS key. Configure `S3_BUCKET`, `MALWARE_SCAN_MODE=clamd`, `CLAMD_HOST`, and `S3_KMS_KEY_ID` in the production secret manager. S3 KMS automatic rotation does not rotate `BANK_ENCRYPTION_KEY`; do not change that application key until a versioned re-encryption procedure has been tested and approved.

## 2. Safe financial operation

### Unknown provider outcome

A network timeout is not proof that a provider rejected a transfer. Never blindly retry a payout or refund whose submission outcome is uncertain.

1. Keep the transfer in NEEDS_REVIEW; do not manually change its state to QUEUED.
2. Query the provider by the original stable nonce/reference and inspect provider dashboard/audit data.
3. Match provider ID, amount, currency, beneficiary, creation time and current status to the HausPro record.
4. If the provider confirms the transfer exists, replay the verified provider status through the supported reconciliation path.
5. If the provider confirms no transfer exists, record evidence and obtain finance approval before retrying.
6. If the provider cannot establish the outcome, leave the transfer quarantined and escalate to finance/provider support.
7. Record the decision and evidence in the incident ticket; do not place bank account numbers or credentials in tickets/logs.

### Webhook incident

- Preserve the correlation ID, provider event ID and payload hash; never log secrets or full bank details.
- Verify signature headers and provider timestamp/replay rules against the current official Stitch documentation.
- Check whether the event ID is already recorded and whether a repeated event has the same payload hash.
- Treat the same event ID with a different payload hash as a security/consistency incident; do not silently mark it processed.
- Compare provider state, payment/payout/refund records and ledger entries before taking corrective action.
- Never use a redirect URL or client-reported success as proof of payment.

### Ledger reconciliation

- Reconcile by currency; never net different currencies against each other.
- Every journal must balance: total debits must equal total credits for each currency.
- Compare internal payout/refund/payment totals with provider settlement reports and bank statements.
- Investigate missing, duplicate, reversed, contradictory and review-state records before releasing additional funds.
- Correct financial records through audited compensating entries; do not edit/delete settled ledger history.

## 3. Database migration and recovery

1. Freeze releases and identify the exact target commit and migration list.
2. Confirm the backup is complete and readable; record backup ID and timestamp.
3. Apply migrations to a staging clone first using the Prisma migrate deploy command.
4. Run Prisma validation, API tests, critical-flow integration tests and a smoke test after migration.
5. For production, use a maintenance window if the migration is not demonstrably backward compatible.
6. Apply the migration from the approved release artifact; capture logs and resulting migration status.
7. Verify health/readiness and key business queries.
8. Roll back application code if needed. Do not assume a database migration can be safely reversed; use the documented forward-fix or restore plan.

## 4. Monitoring and alert conditions

Configure alert delivery to a monitored destination before launch. Suggested initial thresholds require service-owner tuning:

- API readiness fails for 2 consecutive checks.
- HTTP 5xx rate exceeds 2% for 5 minutes or p95 latency exceeds the service SLO for 10 minutes.
- Any payout/refund remains in NEEDS_REVIEW, SETTLED_REVIEW, REVERSED or SUBMITTING beyond the agreed reconciliation window.
- Any ledger journal is unbalanced, or provider settlement totals differ from the ledger.
- Webhook signature failures spike or one provider event ID appears with different payload hashes.
- Database connection exhaustion, migration failure, backup failure or restore-test failure.
- Malware scanner unavailable, upload signature verification failures spike, or storage access policy changes.

Alert messages should include environment, service, timestamp, correlation/event/transfer IDs and a runbook link. They must not include access tokens, webhook secrets, raw payment payloads, bank account numbers, signed URLs or personal documents.

## 5. Security and secret management

- Store secrets in the hosting platform's secret manager, never in source control, mobile bundles, logs or issue comments.
- Use separate credentials and encryption keys for development, staging and production.
- Rotate keys through a documented procedure that accounts for existing encrypted data; do not replace BANK_ENCRYPTION_KEY without a migration/re-encryption plan.
- Restrict production database, object-storage and provider access to least privilege.
- Keep production Swagger disabled unless a formally approved, access-controlled policy says otherwise.
- Require MFA for privileged operations at the identity/provider layer where available, and review administrator access regularly.
- Test signed upload URLs for expiry, traversal, content type, private cache behavior and revocation expectations.

## 6. Incident severity and response

**SEV-1 — suspected unauthorized movement of funds, exposed credentials/bank data, confirmed ledger corruption, or broad authentication compromise**

1. Page the incident commander and finance/security owners immediately.
2. Disable payout submission using the approved feature/configuration switch; do not disable evidence collection or reconciliation.
3. Preserve provider, application, database and audit logs.
4. Revoke/rotate compromised credentials and restrict affected access.
5. Reconcile all in-flight transfers with the provider before resuming payouts.
6. Document decisions, affected records, customer communication and post-incident actions.

**SEV-2 — sustained API outage, webhook processing backlog, notification outage or non-critical data integrity warning**

1. Assign an incident owner and record start time/correlation IDs.
2. Mitigate using a verified rollback or configuration change.
3. Reconcile queued and in-flight events before replaying them.
4. Verify recovery with health checks and business-level smoke tests.

## 7. Evidence to attach to release approval

- CI run URL and commit SHA.
- Migration review, backup identifier and restore-test evidence.
- Staging smoke-test results and physical-device test report.
- Provider sandbox event fixtures/results and webhook signature validation evidence.
- Finance reconciliation report signed by the responsible reviewer.
- Secret/storage/malware configuration evidence without exposing secret values.
- Monitoring/alert delivery test and rollback artifact identifier.
- Named release approver and incident/on-call contact.
