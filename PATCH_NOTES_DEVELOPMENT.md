# HausPro development fixes

This patch preserves the existing screen design and focuses on correctness, session handling, authorization, and app/API integration.

## Changes made

- Added a single-flight refresh flow with request timeouts; transient refresh/network failures no longer clear saved credentials. Definitively rejected refresh credentials clear the local session and notify the auth provider.
- Updated the auth provider to use React Native's `__DEV__` flag, track session expiry, and use the app's JWT-backed sign-out flow from the client profile.
- Added explicit `roleChosenAt` state so the default database role (`CLIENT`) is not mistaken for a role the user chose. First role selection is atomic; the API safe-user response includes this field. Added an additive Prisma migration.
- Fixed onboarding routing so users can reach role selection and verification screens; role checks now read from `user.role`, not `profile.role`.
- Added a light theme palette while retaining the existing blue/dark design language.
- Removed the duplicate activity route; `/activity` serves the feed and `/activity/list` serves the raw activity list. Added the typed client feed call and user-associated payment/payout activity events.
- Fixed the support module's JWT configuration by importing `AuthModule`; fixed the support ticket CTA's state reference.
- Fixed the search screen's API response unwrapping, `AppHeader`'s `right` prop compatibility, the quote screen's undeclared-variable redirect, the dispute condition, and the proof-submitted screen's use of a job ID as a chat ID.
- Enforced verified professionals on quote submission, a server-side maximum of three active quotes, and per-professional quote visibility in job list/detail responses.
- Added expected-amount validation when accepting a quote and made repeat acceptance of the same accepted quote idempotent. Quote price changes now produce a conflict if the client accepts a stale amount.
- Restricted mock payment confirmation to non-production environments explicitly configured with `STITCH_MODE=mock`.
- Acknowledged late successful payment webhooks after cancellation as `NEEDS_REVIEW` and recorded an audit event instead of leaving the provider webhook retrying indefinitely.
- Registered refresh-token cleanup and added scheduled cleanup for expired idempotency keys.
- Normalized South African national-format phone numbers to E.164 at registration and made the phone-verification screen request its initial OTP.
- Removed misleading UI copy that promised automatic confirmation/release before the backend workflow actually supports it.

## Verification status

- **Passed:** TypeScript transpilation/syntax diagnostics for 33 changed JavaScript/TypeScript source files (zero syntax diagnostics).
- **Not run:** Full API build, Prisma client generation/schema validation, mobile typecheck, and Jest tests. Dependency installation did not complete in this environment, so these results must not be treated as passing.

## Apply and verify locally

1. Install API dependencies: `cd api && npm ci`
2. Regenerate Prisma client: `npx prisma generate`
3. Apply the additive development migration: `npx prisma migrate deploy`
4. Validate and test: `npx prisma validate && npm test && npm run build`
5. Install mobile dependencies: `cd ../mobile && npm ci`
6. Run mobile checks: `npx tsc --noEmit`

The API must be regenerated and migrated before starting because the new `User.roleChosenAt` field is used by the code. This patch does not reset the database.
