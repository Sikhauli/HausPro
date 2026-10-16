# Enterprise API Surface

## Existing
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `POST /api/auth/forgot-password`
- `GET /api/auth/me`
- `GET /api/profiles/me`
- `POST /api/profiles/role`
- `GET /api/jobs`
- `POST /api/jobs`
- `GET /api/jobs/:id`
- `GET /api/jobs/:id/quotes`
- `POST /api/jobs/:id/quotes`
- `POST /api/jobs/:id/accept-quote`
- `/api/payments`
- `/api/escrow`
- `/api/disputes`
- `/api/verification`
- `/api/bank-account`
- `/api/activity`

## Added
### Notifications
- `GET /api/notifications`
- `PATCH /api/notifications/:id/read`
- `PATCH /api/notifications/read-all`
- `DELETE /api/notifications/:id`

### Chat
- `GET /api/chats`
- `POST /api/chats`
- `GET /api/chats/:id/messages`
- `POST /api/chats/:id/messages`
- `PATCH /api/chats/:id/read`

### Admin
- `GET /api/admin/dashboard`
- `GET /api/admin/users`
- `GET /api/admin/jobs`
- `GET /api/admin/verifications`
- `GET /api/admin/reports`

### Operations
- `GET /api/health`
- `GET /api/health/live`
- `GET /api/health/ready`

All protected endpoints require JWT authentication. Admin endpoints additionally require the ADMIN role and service-level authorization.

## Additional security and financial endpoints
- `GET /api/auth/sessions` — list active refresh-token sessions for the authenticated user.
- `DELETE /api/auth/sessions/:id` — revoke the session family represented by an owned active session ID.
- `GET /api/admin/ledger?page=0&pageSize=50&jobId=<uuid>` — admin-only ledger page plus currency-level debit/credit reconciliation.
- `POST /api/payments/webhooks/stitch` — HMAC-SHA256 signed canonical payment event endpoint (`x-stitch-signature`). This is not a substitute for implementing and validating the actual Stitch-specific webhook adapter.

Private uploads are served through short-lived signed links. Production must configure `UPLOAD_SIGNING_SECRET`. Do not expose local upload paths directly or treat the ledger's balanced state as proof of a payout settlement.
