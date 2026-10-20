# HausPro security and finance readiness assessment

Assessment date: 2026-10-19  
Scope: source-level review of the current enterprise hardening branch and the operational evidence currently available in this repository. This is not a live cloud penetration test or an attestation that production controls are enabled.

## Findings

### High — production storage controls need environment evidence

**Source change made:** production API startup now fails closed unless S3 storage, ClamAV configuration, and a customer-managed S3 KMS key are configured. S3 writes use SSE-KMS when S3_KMS_KEY_ID is configured. Unit tests were added for startup configuration guards.

**Still unverified:** bucket public-access-block settings, bucket policy, IAM policy, actual object access, malware detection, scanner outage behavior, object retention/lifecycle durations, and KMS automatic rotation in the deployed account. Run the gated staging storage audit and attach the evidence. A successful workflow only verifies the configuration fields it checks.

### High — application bank-encryption key rotation is not yet safely operationalized

The reviewed BankService encrypts account numbers using AES-256-GCM and a dedicated BANK_ENCRYPTION_KEY, but its decryption path retains a legacy JWT_SECRET fallback for older ciphertext. The current schema does not show a per-record encryption-key version. Rotating the environment variable without a versioned re-encryption procedure could make existing bank details undecryptable.

**Required before production payout enablement:** inventory legacy ciphertexts without logging plaintext; implement and test key-versioned dual-read/re-encryption with a recoverable backup; verify counts and authentication tags; remove legacy fallback only after every row is migrated and verified. S3 KMS key rotation is separate from this application key.

### High — privileged MFA and step-up are not evidenced in application source

The reviewed authentication service provides password login, OTP password-reset flows, and refresh-token/session revocation. Password-reset OTP is not privileged-operation MFA. No app-level admin MFA enrollment/challenge or general step-up token was identified in the reviewed auth flow/schema.

**Required:** prove the deployed identity provider enforces MFA for every privileged account and add/verify step-up for sensitive actions (especially payout retry, bank-account changes, dispute resolution, role changes, and secret/config changes). If the identity provider does not enforce this, treat it as an implementation gap, not a passed validation.

### High — monitoring, recovery and rollback need real evidence

Repository runbooks define alert conditions and a restore/rollback procedure, but no monitored destination, delivered/acknowledged test alert, isolated restore report, or executed staging rollback artifact is available in this review.

**Required:** name the on-call owner; trigger and acknowledge a test alert; restore a backup into an isolated environment and verify row counts plus financial invariants; execute rollback of the candidate application artifact in staging and document database recovery/forward-fix behavior.

### High — provider settlement and finance sign-off are data-dependent

The source includes internal payment, payout/refund, webhook and ledger records, but this review has no original provider settlement/export statement, bank statement, period definition, or independent finance sign-off. Internal ledger balance is necessary but does not prove funds settled.

**Required:** reconcile original provider records to each payment, payout, fee, refund and reversal using stable provider references/nonces; reconcile totals by currency to the bank statement; list and disposition all unmatched, duplicate, pending, reversed and NEEDS_REVIEW items; obtain independent finance approval. Do not synthesize missing records or mark finance approval complete.

### Medium — retention coverage needs a data-owner-approved schedule

The reviewed code has targeted cleanup for expired/consumed OTP data and sent/dead notification-outbox rows. A complete, approved retention/deletion policy for uploaded files, verification assets, support conversations, chats/messages, operational logs, audit events and financial records was not evidenced.

**Required:** define legal/product retention periods per record class, preserve records subject to disputes/financial obligations, test deletion and legal holds, and attach job outputs and data-owner/legal sign-off. Do not apply broad deletion to immutable financial/audit evidence without an approved policy.

### Medium — penetration-test closure is unknown

No current penetration-test report, finding register, remediation evidence or retest report was supplied.

**Required:** attach the report reference, close or formally risk-accept critical/high findings, and retain retest evidence. Do not put credentials or personal data in the repository.

## What is now in the branch

- Production storage startup guard and tests.
- Staging-only read-only AWS S3/KMS audit workflow using GitHub OIDC.
- Staging audit setup instructions in the operations runbook.
- Release evidence template and additional deployment checklist gates.

## Verification limits

The connected Vercel context exposed no teams/projects during this session, and no AWS audit role, live deployment credentials, provider settlement export, backup/restore report, alert test, identity-provider MFA evidence, or penetration-test report was available. Therefore no claim is made that the deployed environment has passed these controls.

**Release recommendation: NO-GO for production real-money payouts until all High findings have evidence and security plus finance owners sign off.**
