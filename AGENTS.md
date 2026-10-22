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
- **No external credentials are required to run this stack.** Payments use
  `STITCH_MODE=mock`, email/SMS delivery is suppressed in `NODE_ENV=development`
  (`delivery.service.ts`), uploads go to the local `api/storage` dir signed with
  `UPLOAD_SIGNING_SECRET`, and S3 is only enforced in production. Real Stitch
  (`STITCH_*`), Resend (`RESEND_API_KEY`) and Twilio (`TWILIO_*`) keys are only needed
  for the prod paths — supply them as Base44 secrets, never in the repo.
- **Secrets precedence:** `.env.base44-defaults` (committed dev placeholders) is listed
  *before* `/run/base44/app.env`, so values entered in the Base44 dashboard always win.
  Nothing that the user supplies may be moved under compose `environment:`.
- **Icons:** `@expo/vector-icons` fonts are fetched by the browser at page load. The
  first load after Metro starts can fail the font request (icons render as empty
  boxes). A hard reload of the preview fixes it; the asset itself responds
  `200 font/ttf` on `/assets/?unstable_path=...Ionicons.ttf`.
- **CORS / origins:** the browser loads the app from `https://3000-<suffix>` and calls
  the API at `https://8000-<suffix>/api` (baked in via `EXPO_PUBLIC_API_URL`). The API's
  `CORS_ORIGINS` must therefore include the preview origin; it is built from
  `${BASE44_PUBLIC_HOST_SUFFIX}` in compose — never hardcode a resolved host.
- `@react-native-community/netinfo` probes `https://clients3.google.com/generate_204` on
  web; that request failing logs a console `NetworkError` in dev. It is library noise,
  not an app bug.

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
