# HausPro release evidence record

Use one copy per release candidate. This is an evidence template, not a claim that controls have passed. Do not mark a row PASS without a dated artifact, test output, or named reviewer. Do not paste secrets, raw bank details, access tokens, or signed upload URLs into this file.

## Release identity

- Candidate commit SHA:
- Environment and API base URL (no credentials):
- Audit date/time (UTC):
- Release owner:
- Security reviewer:
- Finance reviewer:
- Incident/on-call owner:

## 1. Private object storage, malware scanning, and encryption

| Control | Result (PASS/FAIL/BLOCKED) | Evidence reference and reviewer |
|---|---|---|
| Staging storage audit workflow passes on this commit | BLOCKED | Workflow run URL / SHA |
| All S3 public-access-block flags enabled; bucket policy not public | BLOCKED | Audit output; cloud account/bucket identifier only |
| Object reads require authorization or short-lived signed URLs; unsigned/direct object access denied | BLOCKED | Test IDs and HTTP status only; never paste signed URL |
| Signed URL expiry and path traversal tests pass | BLOCKED | Automated test run |
| Malware scanner is reachable; clean file accepted; EICAR test file rejected; scanner outage fails closed | BLOCKED | Test record and scanner version |
| Production upload startup fails if bucket, scanner, or KMS key config is missing | CODE CHANGE ADDED; CI PENDING | API test run URL |
| S3 default encryption uses customer-managed KMS key; key enabled and automatic rotation on | BLOCKED | Staging storage audit run; KMS key alias/ARN only |
| Bank-account encryption key has a versioned rotation/re-encryption plan; ciphertext count before/after matches | BLOCKED | Approved rotation job output; no plaintext values |
| Retention/lifecycle rules match approved legal/product retention schedule | BLOCKED | Policy version and data-owner sign-off |

**Important:** S3 KMS rotation does not rotate the application BANK_ENCRYPTION_KEY. Bank-account ciphertext rotation is a separate application/database operation. Do not replace that key until a tested re-encryption process and recovery key custody are approved.

## 2. Alerts, backup/restore, and rollback

| Control | Result (PASS/FAIL/BLOCKED) | Evidence reference and reviewer |
|---|---|---|
| Alert destination is monitored and has a named on-call owner | BLOCKED | Destination type/name (no webhook URL) and owner |
| Test alert was delivered and acknowledged | BLOCKED | Alert event ID, timestamp, acknowledgement |
| Alerts cover API readiness/5xx, payout/refund NEEDS_REVIEW, ledger imbalance, webhook mismatch, scanner failure, DB/backup/restore failure | BLOCKED | Rule names and test evidence |
| Backup job completed and backup is readable | BLOCKED | Backup ID, timestamp, retention, encryption state |
| Restore completed into an isolated environment; row counts and critical financial invariants checked | BLOCKED | Restore report, start/end time, reviewer |
| Previous application artifact identified and rollback executed in staging | BLOCKED | Artifact/deployment ID, test results |
| Database rollback/forward-fix plan tested for the candidate migrations | BLOCKED | Migration IDs, recovery procedure and results |

## 3. Privileged access, authorization, retention, and penetration test

| Control | Result (PASS/FAIL/BLOCKED) | Evidence reference and reviewer |
|---|---|---|
| Privileged accounts require MFA at the identity/provider layer and this was tested | BLOCKED | IdP policy and successful/failed challenge evidence |
| Sensitive admin operations require step-up/re-authentication and reject expired/absent proof | BLOCKED | Route-level test results |
| Role/ownership matrix tested for client, pro, admin, anonymous, and cross-account access | BLOCKED | Test run and endpoint matrix |
| Refresh-token revocation and account-switch/session invalidation tested | BLOCKED | Test run |
| Data retention and deletion schedules are approved and tested for each sensitive record class | BLOCKED | Policy version, deletion job report, legal/data owner |
| Latest penetration-test report reviewed; critical/high findings remediated or formally risk-accepted | BLOCKED | Report ID, finding IDs, retest evidence; do not attach secrets/PII |

## 4. Provider settlement and finance review

| Control | Result (PASS/FAIL/BLOCKED) | Evidence reference and reviewer |
|---|---|---|
| Original provider settlement/export statement obtained for the period and environment | BLOCKED | Provider report ID, period, checksum |
| Provider payment, payout, refund, reversal and fee records matched by stable provider reference/nonce | BLOCKED | Reconciliation report ID |
| HausPro ledger balances by currency and each journal has equal debits/credits | BLOCKED | Reconciliation output / variance report |
| Unmatched, duplicate, reversed, pending, and NEEDS_REVIEW items have documented dispositions | BLOCKED | Exception register ID and case owners |
| Net settlement agrees to provider statement and bank statement; fees/timing differences explained | BLOCKED | Reconciliation totals by currency, no account numbers |
| Finance reviewer signs off independently | BLOCKED | Reviewer name/role, timestamp, approval reference |
| Provider sandbox evidence covers signed webhooks, duplicate/out-of-order delivery, ambiguous submission, payout/refund/reversal states | BLOCKED | Test report ID and provider sandbox event IDs |

Never manufacture settlement data or finance approval. A code test or balanced internal ledger alone does not establish that the provider settled funds.

## Release decision

- [ ] All critical/high findings closed or formally risk-accepted.
- [ ] All mandatory evidence above is PASS, with no unresolved BLOCKED row.
- [ ] Finance and security sign-offs recorded.
- [ ] Real payouts remain disabled until explicit release approval.

Decision: **NO-GO unless all required evidence is complete.**

- Decision owner:
- Decision timestamp:
- Approval/ticket reference:
