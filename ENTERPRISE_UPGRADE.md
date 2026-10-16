# Haus Pro — Enterprise Upgrade

This package upgrades the existing Haus Pro application toward production-grade mobile/backend engineering.

## Engineering additions

- Feature-oriented TypeScript architecture for new mobile code.
- TanStack Query provider with persistence-ready configuration and exponential retry policy.
- Zustand application/session stores.
- Centralized API contract types and query keys.
- Typed design tokens and reusable enterprise UI primitives.
- Secure session boundary and role-aware routing.
- API request correlation IDs and structured JSON logging.
- Health/readiness endpoints suitable for load balancers and container orchestration.
- Global exception envelope with correlation ID.
- Security headers, body-size limits and production CORS configuration.
- Idempotency support for money/job mutation paths.
- Audit-log architecture and security-event vocabulary.
- Operational documentation, incident checklist, deployment checklist and ADRs.
- CI workflow for API tests/build and mobile typecheck.
- Docker production baseline and environment validation.
- Backup/restore, migrations and rollback runbook.
- Test strategy covering unit, integration, contract and end-to-end boundaries.

## Important

The original application contains working legacy JavaScript screens. They are intentionally preserved while new enterprise foundations are introduced incrementally. This avoids a dangerous all-at-once rewrite. Existing flows should be migrated feature-by-feature behind the same navigation/API contracts.

## Follow-up enterprise screens and API (2026-10-12)

The follow-up pass adds a first-party support centre rather than leaving the profile/settings links dangling:

- Support ticket list, creation, conversation and replies.
- Ticket ownership enforcement on reads and replies; admins can operate the support queue.
- Transactional creation of a ticket and its first message.
- Notification preference persistence (push/email/SMS flags); SMS opt-in requires a verified phone number.
- Privacy/security, personal details, sign-out, payment guidance and account deletion request guidance screens.
- Admin support queue and an auditable OPEN → UNDER_REVIEW dispute transition. This transition does not settle funds.
- Notification list response typing corrected to match the API `{ items, unreadCount }` envelope.
- Added unit test coverage for ticket access/closed-ticket replies and SMS verification requirements.

Still not production-complete: email/SMS/push delivery providers, self-service profile editing, session/device management, actual account deletion orchestration, full dispute settlement, real payment webhooks/payouts, private object storage, and end-to-end device tests. Do not describe those as implemented.
