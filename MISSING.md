# Haus Pro Enterprise Delta

## Existing foundation retained

- Expo Router mobile shell
- Auth/register/login/forgot-password
- Client and Pro tabs
- Job posting/details/quotes
- Payment/escrow flow
- Proof/completion/dispute flow
- Verification foundation
- Bank/earnings/activity
- Offline queue foundation
- NestJS + Prisma API
- JWT refresh-token rotation
- Helmet/CORS/validation/idempotency/correlation IDs

## Enterprise additions in this release

- TanStack Query root provider and retry policy
- Zustand client-state store
- SecureStore credential boundary
- Typed API envelopes/contracts/query keys
- Zod validation foundation
- React Hook Form dependency foundation
- Notifications persistence + API
- Chat/participant/message persistence + API
- Admin dashboard/users/jobs/verifications/reports API
- Admin mobile screens
- Notifications/mobile chat/search screens
- Audit-event persistence foundation
- Security service foundation
- Rate limiting
- Liveness/readiness health endpoints
- Structured request logging
- Graceful shutdown
- Production environment template
- CI pipeline
- Production/security/runbook documentation
- Prisma migration for enterprise data
- Enterprise design token foundation

## Remaining migration work

The legacy screens are intentionally not deleted. Full production migration should proceed feature-by-feature: convert each remaining `.js` screen to `.tsx`, move network calls into typed API modules, add Zod response parsing, replace direct local state with query/store boundaries where appropriate, and add device-level E2E coverage for every critical money/auth/verification flow.

## Follow-up pass status (2026-10-12)

Implemented in source, pending a successful build and staging validation:
- Support tickets, messages, requester/admin access controls, support queue and mobile conversations.
- Persisted notification preferences; SMS opt-in requires a verified phone number.
- Settings screens for personal details, security, notifications, payments, sign-out and account-deletion request guidance.
- Admin dispute transition OPEN → UNDER_REVIEW with audit event and separate review note.
- Correct notification list response contract in the mobile API client.

Still missing / external dependencies:
- Real email, SMS and push-notification providers and device-token registration.
- Provider-backed payout transfers, signed/verified webhooks, replay protection and reconciliation.
- Automated escrow release policy/worker and complete dispute settlement/refund/release flow.
- Private object storage, malware scanning, signed image reads and retention cleanup.
- Secure session/device listing and revocation, and account deletion orchestration. Full-name and skills profile editing are now implemented; contact-detail changes still require a verification workflow.
- Full integration/E2E tests and a successfully generated API package lockfile.
