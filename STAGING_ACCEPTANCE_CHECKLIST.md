# Haus Pro — staging acceptance checklist

## Before deploying
- [ ] Back up the staging database and confirm restore access.
- [ ] Configure the API environment from `api/.env.example` without copying placeholder secrets.
- [ ] Keep `STITCH_PAYOUTS_ENABLED=false` until provider sandbox verification is complete.
- [ ] Set a real Expo/EAS project UUID in `mobile/app.json` (`expo.extra.eas.projectId`) for push notifications.
- [ ] Set `TRUST_PROXY_HOPS` to the exact trusted reverse-proxy topology; keep `0` if the API is directly exposed.
- [ ] Confirm Swagger remains disabled in production and is enabled only in development as needed.
- [ ] Provision a private S3 bucket with least-privilege IAM and a reachable ClamAV daemon.
- [ ] Configure Resend and Twilio test/sandbox credentials.

## Install, generate and verify
```bash
cd api
npm install
npx prisma validate
npx prisma generate
npx prisma migrate deploy
npm run build
npm test
```

```bash
cd ../mobile
npm ci
npm run typecheck
```

- [ ] Apply `api/prisma/migrations/20261012193000_enterprise_delivery_payouts/migration.sql` through the normal Prisma migration workflow after validating all earlier migrations.
- [ ] Confirm that old bank accounts have `accountTypeConfirmedAt = NULL` and cannot be paid until re-confirmed.

## Stitch sandbox scenarios
- [ ] Checkout returns a real allowlisted payment URL; mock mode is not enabled in production.
- [ ] Successful payment webhook is verified with Svix and creates one capture ledger entry set.
- [ ] Duplicate event ID is idempotent; invalid signature is rejected.
- [ ] Suppress a webhook and confirm payment status is recovered by external-reference reconciliation.
- [ ] Confirm client completion, wait through the configured hold period in staging, and verify payout is not marked `RELEASED` before a provider `DisbursementCompleted` result.
- [ ] Force a payout timeout after provider acceptance and verify lookup-by-nonce recovers it without a second payout.
- [ ] Verify payout error returns escrow to a safe state; only confirmed failures or configuration blocks can be manually retried.
- [ ] Verify payout reversal creates reversing ledger entries and flags the job for review.
- [ ] Resolve a dispute by release and by refund; dispute remains under review until provider-confirmed settlement.
- [ ] Confirm unmatched dashboard-initiated refund/disbursement events appear in admin reconciliation.

## Security and delivery scenarios
- [ ] Cross-user attempts to view another user's payment, proof, bank account or support ticket are denied.
- [ ] Phone OTP has expiry, cooldown, attempt cap and E.164 validation; codes are hashed in the database.
- [ ] Password-reset email is delivered by Resend; phone OTP is delivered by Twilio.
- [ ] Expo push tokens register, notifications respect preferences, invalid tokens are removed and logout revokes the current device token.
- [ ] Outbox retry/backoff and dead-letter states work after a provider outage.
- [ ] S3 bucket is private; signed URLs expire; invalid file signatures and ClamAV detections are rejected; scanner outage fails closed.
- [ ] Admin reconciliation shows global ledger debit/credit totals per currency and all ambiguous provider exceptions.

## Go-live gate
- [ ] Finance reconciles every sandbox payment, payout, refund and reversal against Stitch.
- [ ] Security review and independent code review completed.
- [ ] No unresolved `NEEDS_REVIEW`, `SETTLED_REVIEW`, unmatched webhook or ledger imbalance remains.
- [ ] Only after sign-off, configure live Stitch credentials and explicitly enable payouts.


## Phase 1 hardening checks
- [ ] Verify duplicate job-create requests with the same idempotency key return the same job.
- [ ] Verify concurrent duplicate requests do not create duplicate jobs.
- [ ] Verify reusing a key with a different body returns HTTP 409.
- [ ] Verify query-string secrets do not appear in HTTP logs.
- [ ] Verify spoofed `X-Forwarded-For` is ignored unless the configured proxy chain is trusted.
- [ ] Verify `/docs` is unavailable in production.
- [ ] Verify reconciliation catches an intentionally imbalanced journal in staging and returns no false negatives for balanced journals.
