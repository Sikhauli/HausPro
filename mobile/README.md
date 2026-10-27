# Haus Pro Mobile

React Native + Expo Router client for the HausPro NestJS API. The existing screens and visual design are retained; API and production hardening should not introduce an unrequested redesign.

## Architecture

- `app/` contains Expo Router screens, including client, professional and admin flows.
- `src/core/api/client.ts` centralizes typed API contracts and authenticated requests.
- `src/lib/httpClient` owns HTTP transport and auth/session handling.
- `src/theme/` contains the shared design tokens.
- The API is the business and authorization boundary. The mobile client must not connect directly to PostgreSQL or contain provider secrets.

## Local development

From `mobile/`:

```bash
npm ci --legacy-peer-deps
npm run typecheck
npm run check:routes
npx expo start
```

For a physical device, set `EXPO_PUBLIC_API_URL` to a reachable development API URL in the local environment. Local development may use HTTP on a trusted development network; do not use HTTP for production.

## Production build configuration

The EAS `production` profile sets `EXPO_PUBLIC_ENV=production`. Before running a production build, configure `EXPO_PUBLIC_API_URL` in the EAS build environment to the canonical **HTTPS** API base URL, including the `/api` prefix, for example:

```text
EXPO_PUBLIC_API_URL=https://api.example.com/api
EXPO_PUBLIC_ENV=production
```

The app intentionally fails the production bundle if `EXPO_PUBLIC_API_URL` is missing, malformed, uses HTTP, or points to localhost. This prevents a release build from silently targeting a developer machine. Replace the example domain with the actual deployed API domain; do not copy the example literally.

Only public client configuration may use `EXPO_PUBLIC_*` variables. Never place JWT signing secrets, database credentials, bank encryption keys, Paystack/Stitch private keys, webhook secrets, or storage credentials in the mobile app.

## Admin analytics

The admin dashboard links to `/admin/analytics`. It uses the authenticated `GET /api/admin/analytics?days=30` endpoint, supports 7/30/90-day trends, and shows aggregate user/job/payment/escrow/dispute metrics and paid volume by currency. Access control remains server-side through the admin role and MFA guards; hiding a screen in the client is not an authorization control.

Financial analytics are operational aggregates, not bank settlement proof. Use the API's provider reconciliation and ledger views for financial operations. Live payouts remain unavailable until the provider and reconciliation process are approved.

## CI checks

The repository CI validates Prisma, builds the API, applies migrations to a disposable PostgreSQL database, runs API tests, checks Expo routes and TypeScript, and exports the mobile JavaScript bundles for Android and iOS. These checks do not replace EAS signing, device testing, staging-provider verification, accessibility review, or a production backup/restore rehearsal.
