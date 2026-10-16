# Haus Pro Mobile — Enterprise React Native Frontend

This is the mobile frontend scaffold built from the supplied **HAUS PRO Development Workflow for AI Command**.

## Architecture judgment

The source document is strong as an operational build protocol. It correctly prioritizes:

1. ledger before checkout;
2. verification before money movement;
3. idempotency + correlation IDs;
4. offline-first mutation queues;
5. RLS and pgTAP;
6. signed Stitch webhooks;
7. reconciliation and kill switches.

The frontend therefore follows the same boundaries: components do not call Supabase directly; API access is centralized in `src/lib/api.js`; mutations can be routed through the offline queue; and sensitive payment/verification state is rendered as server state rather than inferred from browser redirects.

## Important limitation

The supplied file references a separate **v2** document for exact database columns, RPC signatures, Edge Function request/response contracts and screen specifications. That v2 document was not included. I have therefore NOT invented a full backend contract. The API layer uses the exact function/RPC names explicitly present in the supplied workflow and keeps payload mapping centralized so it can be aligned to v2 without rewriting screens.

Before production, reconcile `src/lib/api.js` with the actual generated Supabase types and v2 schema.

## UI direction

- Enterprise single-pane mobile UI
- 10–12px default body typography
- high-density cards and controls
- dark/light theme
- explicit status badges
- offline banner
- queue visibility
- payment state that does not trust redirect completion
- verification gating
- client and professional workspaces

## Run

```bash
cp .env.example .env
pnpm install
pnpm start
```

For a real device, configure the dev/staging Supabase URL and anon key. Never put `SUPABASE_SERVICE_ROLE_KEY`, Stitch secrets, or WhatsApp secrets in the mobile app.

## Dependencies

The supplied project is currently on Expo SDK 57 / React Native 0.86.x. Keep the Expo SDK family aligned when installing/upgrading packages.

## Backend contracts still required

From the supplied workflow, the mobile app expects these named operations to exist:

- `rpc-gateway`
- `auth-login` (for non-email identifier login if supported)
- `upload-verification-photo`
- `stitch-create-payment`
- RPCs: `accept_quote`, `submit_proof`, `client_confirm_completion`
- gateway RPC routes: `profile.set_role`, `verification.create`, `verification.phone_otp`, `verification.submit`, `create_job`, `create_quote`, `open_dispute`, `pro_bank_account.upsert`

These are centralized in `src/lib/api.js`.

## Production hardening still required

- exact v2 contract alignment
- generated DB types
- Sentry SDK + PII redaction
- real MMKV queue worker with dependency ordering/DLQ
- certificate pinning
- jailbreak/root detection
- screen-capture protection on checkout/bank screens
- biometric/device binding if required by threat model
- complete automated offline test harness
- real payment polling after Stitch return
- secure upload implementation using the server-issued storage path
- E2E tests on low-end Android
