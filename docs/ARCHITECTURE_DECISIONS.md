# Haus Pro Architecture Decisions

## ADR-001: Keep the existing mobile experience stable

**Decision:** Enterprise hardening should preserve the current mobile design and migrate legacy JavaScript screens incrementally. New typed API modules may be used behind existing screens without requiring a wholesale visual rewrite.

**Reason:** Reduces regression risk while API contracts and workflows are being stabilized.

**Consequence:** Legacy screens and compatibility adapters remain technical debt; tests must cover both legacy and typed client paths until migration is complete.

## ADR-002: Treat payment state as server-authoritative

**Decision:** The mobile client may initiate an operation but cannot authoritatively declare a payment, escrow release, payout, or refund successful.

**Reason:** Client devices and network requests are untrusted and retries are normal.

**Consequence:** Provider webhooks, idempotency, state-machine guards, ledger reconciliation, and audit records are release gates for real-money operations.

## ADR-003: Keep uploads private and time-limited

**Decision:** Uploads are stored under server-generated names and accessed through short-lived signed URLs. Production upload paths fail closed if malware scanning or storage is unavailable.

**Reason:** Job evidence, proof-of-delivery, and verification images can contain sensitive personal information.

**Consequence:** Storage, scanner, signing-key, cleanup, and retention behavior must be tested as operational dependencies.

## ADR-004: Separate schema deployment from application assumptions

**Decision:** Every schema change must be represented by a reviewed Prisma migration; the production container runs prisma migrate deploy before starting the API.

**Reason:** Generated Prisma delegates and actual database tables can drift independently.

**Consequence:** CI must validate and generate the client, and release checks must verify migration state against a staging-like database. Do not use destructive schema reset commands on shared data.

## ADR-005: Fail closed on production configuration

**Decision:** Production must explicitly configure database connectivity, signing/encryption keys, CORS, storage, malware scanning, and required delivery/payment-provider credentials. Mock payment mode is not a production fallback.

**Reason:** Silent fallback to insecure or non-delivering modes creates misleading success states.

**Consequence:** Configuration changes are release changes and must be reviewed without exposing secret values.
