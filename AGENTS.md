# AGENTS.md — Base44 sandbox notes (Haus Pro)

Fullstack repo with two runnable projects. The sandbox stack is defined in
`docker-compose.base44.yml` (development-oriented: cloned source is bind-mounted
and each service runs a live-reload dev command).

| service | what it is | host port | notes |
| --- | --- | --- | --- |
| `web` | `mobile/` — Expo Router app served by the Metro web dev server | **3000** (preview entry) | `npx expo start --web --port 8081`, mapped 3000→8081 |
| `api` | `api/` — NestJS + Prisma REST API | 8000 | `npm run start:dev` (`nest --watch`), docs at `/docs` |
| `db` | PostgreSQL 16 | internal only | data in the `db-data` volume |

Start / restart:

```bash
docker compose -f docker-compose.base44.yml up -d --build
docker compose -f docker-compose.base44.yml logs -f api web
```

## Non-obvious things that will bite you

- **`mobile/` needs `--legacy-peer-deps`.** `package.json` pins `react-native@0.86.3`
  while `react-native-reanimated@4.1.x` declares `peer react-native@0.78 - 0.82`.
  A plain `npm ci` fails with ERESOLVE; the compose command uses
  `npm ci --legacy-peer-deps`. Align those versions to drop the flag.
- **`api/package-lock.json` was out of sync with `package.json`** (`ajv` was bumped to
  `^8.20.0` without regenerating the lock), so `npm ci` refused to install. The lock was
  regenerated once; keep it in sync when changing `api/package.json`.
- **Do not set `CI=1` for the `web` service.** Expo CLI then runs Metro in CI mode with
  file watching disabled, and no edit ever appears in the preview.
- **No external credentials are required for local development.** Checkout uses
  `PAYSTACK_MODE=mock`. Paystack transfers/payouts must remain disabled unless a
  controlled sandbox acceptance test is explicitly being run. Email/SMS delivery is
  suppressed in `NODE_ENV=development` (`delivery.service.ts`); uploads use the
  local `api/storage` directory with signed URLs, while S3 and malware scanning are
  enforced in production. Paystack sandbox, Resend (`RESEND_API_KEY`) and Twilio
  (`TWILIO_*`) credentials belong in the deployment secret store, never in Git.
  Do not use Stitch as the HausPro checkout provider.
- **Secrets precedence:** `.env.base44-defaults` (committed dev placeholders) is listed
  *before* `/run/base44/app.env`, so values entered in the Base44 dashboard always win.
  Nothing that the user supplies may be moved under compose `environment:`.
- **Icons / dev-server origin allowlist.** `mobile/app.config.js` sets
  `extra.router.origin` to the preview origin **only** when `BASE44_PREVIEW_MODE === "1"`,
  fed by `BASE44_PREVIEW_WEB_ORIGIN` (`https://3000-${BASE44_PUBLIC_HOST_SUFFIX}`) in compose.
  Without it Expo CLI's CORS middleware sees the browser's `Origin` (public preview host)
  differing from the request `Host` (sandbox host) and rejects every CORS-mode request —
  the vector-icon font files fail (`document.fonts` reports `ionicons:error`) so all icons
  render as empty boxes, and asset/HMR requests error out. Never hardcode the resolved host;
  with the flag unset, app.json behavior is unchanged.
- **CORS / origins:** the browser loads the app from `https://3000-<suffix>` and calls
  the API at `https://8000-<suffix>/api` (baked in via `EXPO_PUBLIC_API_URL`). The API's
  `CORS_ORIGINS` must therefore include the preview origin; it is built from
  `${BASE44_PUBLIC_HOST_SUFFIX}` in compose — never hardcode a resolved host.
- `@react-native-community/netinfo` probes `https://clients3.google.com/generate_204` on
  web; that request failing logs a console `NetworkError` in dev. It is library noise,
  not an app bug.

## Pre-existing warnings (not caused by the sandbox setup)

- `[Layout children]: No route named "verify/id-upload" exists...` — `app/(onboarding)/_layout.js`
  declares `<Stack.Screen name="verify/id-upload" />` but the child route is `verify`
  (which has its own `_layout.js`). Files still resolve, so the screens work; only the
  declared name is wrong.
- `props.pointerEvents is deprecated` / `"shadow*" style props are deprecated` — React
  Native Web deprecations from app styles.
- `[BuilderBridge] No parent window found` and the React Native DevTools download warning
  are preview-host / offline-sandbox noise.
- `api` logs `prisma:warn Prisma failed to detect the libssl/openssl version` — harmless in
  this container; Prisma works.

## Demo data

Demo accounts and one open job are seeded by `api/prisma/seed.ts`:

```bash
docker compose -f docker-compose.base44.yml exec api npx ts-node prisma/seed.ts
```

`client@haus.local` / `pro@haus.local`, password `Password123!`. The script upserts the
users but inserts a **new** demo job on every run, so run it once.

## Verifying the stack

```bash
curl -s http://localhost:8000/api/health                      # {"status":"ok",...}
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/   # 200 HTML shell
curl -s -X POST http://localhost:8000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"identifier":"client@haus.local","password":"Password123!","devicePlatform":"web"}'
```

In the preview: the app opens on the login screen, sign in with the seeded client, pick
the Client role (first-run onboarding), then the Jobs tab lists "Demo home service" and
its detail page renders location/status from the API. API requests are logged by the
`api` service (`[HTTP] {"method":...}`), which is the quickest way to confirm the UI is
really talking to the backend.
