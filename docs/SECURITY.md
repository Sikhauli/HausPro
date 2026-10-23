# Haus Pro Security Baseline

This document describes the intended security posture and the controls that must be verified before production. It is not a penetration-test report or legal compliance certification.

## Identity and access

- All private API routes require a valid access token; role checks are enforced separately from authentication.
- Never make escrow, bank, verification, job, or portfolio mutation endpoints public to work around a client-side 401.
- Access to a job, escrow, dispute, bank record, or portfolio mutation must be authorized against the authenticated user and the resource owner/participant relationship.
- Refresh tokens must be stored securely on mobile, rotated/revoked server-side, and never logged.
- Apply stricter rate limits to login, refresh, OTP, password reset, payment creation, and webhook-adjacent endpoints.

## Uploads and private media

- Accept only explicitly supported image types, enforce the server-side size limit, and validate file signatures rather than trusting MIME headers.
- Scan uploads with ClamAV in production. Production configuration must fail closed if scanning is unavailable.
- Store uploads in private object storage with least-privilege access; return short-lived signed URLs instead of public object URLs.
- Strip location and other identifying metadata where supported.
- Use opaque server-generated storage names. Never use user-provided paths as object keys.
- Clean up a stored object if its database record cannot be persisted. Treat cleanup failure as an operational alert.
- Keep verification and proof-of-delivery media private and restrict URL lifetime and access.
- Define retention/deletion rules for rejected verification files, deleted portfolio items, completed jobs, and legal disputes before launch.

## Payments, escrow, and ledger

- Keep test/mock payment behavior isolated from production configuration.
- Verify webhook signatures against the raw request body, deduplicate provider event IDs, and make state transitions idempotent.
- Do not trust client claims that a payment succeeded. Confirm provider state server-side before funding escrow or changing job status.
- Reconcile provider balances, payment attempts, escrow records, ledger entries, payout transfers, and refunds.
- Require explicit dual approval for high-value payout operations and retain an audit trail.
- Never enable automatic release or real payouts until failure/retry behavior and reconciliation are tested with provider sandbox events and controlled fault injection.
- Manual ledger edits and provider-state overrides require a documented, authorized process.

## Secrets and encryption

- Keep secrets in the deployment secret manager, never in source control or client bundles.
- Use separate keys for JWT signing, bank-account encryption, upload signing, and provider webhooks.
- Rotate exposed keys and document how encrypted data is re-encrypted before retiring old keys.
- Do not log environment values, bearer tokens, OTPs, bank account numbers, identity documents, or raw webhook payloads containing personal data.
- Verify production config validation rejects missing or unsafe values.

## API and infrastructure

- Enforce DTO validation, request size limits, secure headers, exact CORS allowlists, and trusted-proxy configuration.
- Use database least privilege, encrypted connections, backups, restore drills, migration review, and tested readiness gates.
- Keep detailed exceptions in server logs with correlation IDs; return stable, non-sensitive error messages to clients.
- Patch dependencies regularly and review dependency advisories before releases.
- Ensure CI checks are required by branch protection before merging; no status is not a successful status.

## Privacy and regulatory review

Haus Pro may process personal information, identity verification media, location information, messages, and financial records. Before launch, obtain a qualified South African privacy/legal review of POPIA obligations, lawful basis, notices/consent, data-subject requests, retention, cross-border transfers, operator agreements, breach response, and payment-provider responsibilities. This document does not establish legal compliance.
