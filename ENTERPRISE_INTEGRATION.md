# Haus Pro — Enterprise Integration Pass

This pass keeps the existing mobile UI and strengthens the system behind it. The goal is to make the existing screens operate against the NestJS/Prisma API instead of relying on legacy response shapes or duplicated clients.

## What changed

### Backend
- Canonical paginated job listing with server-side search and status filtering.
- Job detail now includes quotes, payment intent, escrow and proof state.
- Quote submission is idempotent/upserted per professional + job.
- Quote acceptance only accepts submitted quotes and returns the updated quote.
- Logout now revokes the presented refresh-token family correctly.
- Verification resend endpoint added; development OTP remains `123456`.
- Admin verification review workflow: approve/reject + reason + user notification.
- Admin user role management endpoint.
- Admin operational dashboard expanded with professionals, clients, funded escrows and disputes.
- Notifications now return `{ items, unreadCount }`.
- Dispute listing endpoint added for client/pro workflows.
- Existing chat, bank, payment, escrow, activity and notification endpoints retained.

### Mobile
- A single typed API boundary was added at `src/core/api/client.ts`.
- Feature service modules were added under `src/features/*` for jobs, verification, payments, chat, notifications, admin, disputes, bank and activity.
- The legacy `src/lib/api.js` remains as a compatibility facade so existing UI screens do not need a visual rewrite.
- `httpClient` now uses SecureStore consistently and supports JSON + multipart uploads.
- Supabase credentials are optional for API startup; the mobile API URL is the required runtime dependency.
- Existing screens are adapted to canonical backend fields while preserving their current UI.
- Added admin jobs, admin reports, verification review actions, escrow workflow screen and a real dispute detail screen.
- Notifications support read/read-all behavior.
- Chat detail marks messages read and uses the typed service boundary.

## Money workflow

Client posts job → professionals browse open jobs → verified professional submits/upserts quote → client accepts quote → payment intent is created → Stitch/mock checkout confirms payment → escrow locks → professional submits proof → client confirms completion → escrow releases → job completes.

## Verification workflow

Role selection → verification record → phone OTP → ID/selfie uploads → pro skills submission → pending review → admin approve/reject → notification → verified professional can quote.

## Operational workflow

Authenticated user → role-authorized API → server-side ownership checks → Prisma transaction for state changes → activity/audit/notification where applicable → mobile query invalidation/refresh.

## Security boundaries

- JWT remains server-authoritative.
- Client navigation parameters are not trusted for authorization.
- Refresh tokens remain in SecureStore on mobile.
- Bank account numbers are encrypted server-side; only masked account data is returned.
- Mock payment confirmation is blocked in production.
- Admin actions are protected by `ADMIN` role.
- Verification approval/rejection is server-side and records reviewer/time.


## Enterprise financial and delivery pass

- Real Stitch Pay By Bank checkout uses the official OAuth client-credentials flow and GraphQL `clientPaymentInitiationRequestCreate` mutation. Configure `STITCH_CLIENT_ID`, `STITCH_CLIENT_SECRET`, `STITCH_REDIRECT_URI` and a Svix webhook subscription. Provider redirects are never treated as payment confirmation; signed webhooks drive state changes.
- Stitch disbursements use `client_disbursement`, a stable nonce, and `STITCH_BANK_ID_MAP_JSON`. Payouts remain disabled unless `STITCH_PAYOUTS_ENABLED=true`. The auto-release worker uses a configurable minimum delay and only marks escrow `RELEASED` after a provider-confirmed `DisbursementCompleted` event.
- Admin dispute release/refund actions are available under `/api/admin/reports/:id/resolve-release` and `/resolve-refund`; dispute state remains under review until a signed provider event confirms settlement.
- `STITCH_WEBHOOK_SECRET` must be the Svix signing secret (`whsec_...`) for the modern Stitch webhook subscription. Configure signed subscriptions for payment requests, disbursements and refunds at the same HTTPS endpoint; select the `id`, `externalReference`/`nonce`, `amount` and `state`/`status` fields that this handler reads. `PAYMENT_WEBHOOK_SECRET` is an internal canonical-event signing key and must be different. Do not mix this Svix endpoint with the legacy `X-Stitch-Signature` webhook format.
- Production uploads require private S3-compatible storage (`S3_BUCKET`, `AWS_REGION`) and ClamAV (`MALWARE_SCAN_MODE=clamd`, `CLAMD_HOST`, `CLAMD_PORT`). The service fails closed if scanning is disabled or unavailable in production. Grant the API's IAM role only required bucket object permissions; do not make the bucket public.
- OTP delivery uses Twilio SMS and Resend email; push delivery uses Expo Push Service. Production startup validates email/SMS provider configuration. Device tokens are registered at `POST /api/notifications/devices`.
- Configure `STITCH_BANK_ID_MAP_JSON` from the exact Stitch bank IDs approved for your client, e.g. map the UI's stored `bankName` value to the provider's enum. Do not enable payouts until the mapping and recipient account types have been sandbox-tested.
- Set `expo.extra.eas.projectId` to the real Expo/EAS project UUID (from `eas project:info`) for push-token registration; it is not committed because the account-specific UUID is not available in this workspace.

Official integration references:
- Stitch client tokens: https://docs.stitch.money/authentication/client-tokens
- Stitch Pay By Bank integration: https://docs.stitch.money/payment-products/payins/paybybank/integration-process
- Stitch disbursements: https://docs.stitch.money/payment-products/payouts/disbursements
- Stitch refunds: https://docs.stitch.money/payment-products/payins/paybybank/refunds
- Stitch/Svix webhooks: https://docs.stitch.money/webhooks/using_webhooks
