# Haus Pro — Phase 0 Audit (read-only)

Date: 2026-10-22 · Branch: `base44/setup-3022c47c` (see §0) · Method: static read of the whole repo — `api/src`, `api/prisma` (schema, 17 migrations, seed), `mobile/app`, `mobile/src`, configs, Docker files, every root `.md`. No product code was modified in Phase 0.

**Historical snapshot notice (2026-10-23):** this Phase 0 report records the repository as read on 2026-10-22. The working branch has since changed, including CI, Docker, upload cleanup, migration, and documentation updates. Treat the historical claims below as evidence of that snapshot, not as a current release gate; verify the current branch and CI before acting on any item.

## 0. Environment / branch note

This workspace is managed by Base44, which commits work to the app's working branch (`base44/setup-3022c47c`) and pushes it automatically. I cannot cut a local `feature/enterprise-completion` branch from `staging` here; the PR will be opened from the working branch. Nothing in Phase 0 was pushed to `staging` or `main`.

## 1. Claims verified against this checkout

The supplied claims came from a partial snapshot (docs + a compiled `dist`). The live source refutes most of them — the snapshot was stale.

| # | Claim | Verdict | Evidence |
|---|---|---|---|
| 1 | jobs / quotes / escrow / notifications / profiles-modules missing | **REFUTED** | `api/src/jobs/jobs.controller.ts`, `api/src/escrow/escrow.controller.ts`, `api/src/notifications/notifications.controller.ts`, `api/src/users/users.controller.ts` all exist and `AppModule` registers them (`api/src/app.module.ts` imports `JobsModule`, `PaymentsModule`, `EscrowModule`, `DisputesModule`, `NotificationsModule`, `UsersModule`, …). The missing controllers in the snapshot (jobs/quotes, escrow, notifications, profiles) are all present here. |
| 2 | `docs/PRODUCTION_RUNBOOK.md`, `docs/SECURITY.md`, `docs/ARCHITECTURE_DECISIONS.md` absent while referenced | **CONFIRMED** | No `docs/` directory exists; `README_ENTERPRISE.md` ("Read `docs/PRODUCTION_RUNBOOK.md`, `docs/SECURITY.md` and `docs/ARCHITECTURE_DECISIONS.md`") points at files that do not exist. Related operational content exists only as root-level checklists (`DEPLOYMENT_CHECKLIST.md`, `STAGING_ACCEPTANCE_CHECKLIST.md`). |
| 3 | Dev OTP `123456` hardcoded in `verification.service` | **REFUTED (as stated) / DEV BACKDOOR EXISTS, GATED** | No literal `123456` in `verification.service.ts`. However the OTP is returned **in the API response body** in dev/test: `verification.service.ts:115` returns `{ accepted: true, ...(this.configDevelopment() ? { developmentCode: code } : {}) }` with `configDevelopment()` gated on `NODE_ENV ∈ {development, test}` (`:118`); same pattern in `auth.service.ts:107`. Safe in prod config, but the backdoor is one env-var mistake away — recommend removing `developmentCode` entirely in favour of a dev delivery log line. |
| 4 | No rate limiting in API code | **REFUTED** | `ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])` + `ThrottlerGuard` as `APP_GUARD` (`api/src/app.module.ts:105` and providers list); stricter per-route limits on OTP endpoints (`verification.controller.ts:19` `@Throttle({ default: { limit: 10, ttl: 60_000 } })`, `:20` resend 3/min). Gap: auth/login and payment routes use only the global 120/min. |
| 5 | Bank-account encryption key derived from `JWT_SECRET` | **PARTIALLY REMEDIATED** | Dedicated `BANK_ENCRYPTION_KEY` is required, min 32 chars, and must differ from `JWT_SECRET` (`bank.service.ts:12-14`). But a legacy decrypt path still falls back to `JWT_SECRET` (`bank.service.ts:35-39`) with no key-version id and no re-encryption migration — ciphertexts encrypted under the old key remain decryptable with a token-signing secret until migrated. |
| 6 | `api/Dockerfile`: CMD path wrong; `npm ci --omit=dev` before build; no `prisma migrate deploy` | **MOSTLY REFUTED; 2 REAL GAPS** | Multi-stage Dockerfile: build stage runs full `npm ci` then `nest build`; runtime copies `dist` from build, `USER node`, `CMD ["node", "dist/main.js"]` — matches the real build layout (`api/dist/main.js` at root; `tsconfig.json` `outDir ./dist`, `nest-cli.json` `sourceRoot src`). **Current branch has since added `prisma migrate deploy` before API startup and a `/api/health/ready` Docker healthcheck.** Deployment behavior still requires an image-level smoke test against a disposable database. |
| 7 | Mobile: typed client, feature services, TanStack Query, Zustand, SecureStore, Zod, RHF — wired vs only installed? | **MOSTLY WIRED** | All are installed (`mobile/package.json:19-21,39,46,56-57`) and used: typed Zod-validated client `mobile/src/core/api/client.ts` (schemas + `typedApi`), feature services `mobile/src/features/*/**.service.ts`, query provider `mobile/src/core/query/QueryProvider.tsx` + centralised query keys `src/core/api/queryKeys.ts`, Zustand store `src/store/app.store.ts`, `expo-secure-store` session boundary `src/core/storage/secureSession.ts`. The **legacy `.js` screens remain** (per `ENTERPRISE_UPGRADE.md`'s deliberate incremental-migration policy) and `src/lib/api.js` is now a thin compatibility facade over `typedApi` — 10+ screens still import it (`(auth)/login.js`, `(tabs-client)/jobs.js`, `(tabs-client)/activity.js`, `(tabs-pro)/*`, …). RHF/Zod forms: dependency-level only in legacy screens; new `.tsx` screens use them. |
| 8 | `main.ts`: uploads route serves signed local files; CORS allowlist admin-dashboard-only | **CONFIRMED (uploads) / REFUTED (CORS rationale)** | `main.ts:66-79` serves `/uploads/:filename` only after HMAC signature + expiry validation; in S3 mode it 404s and the service returns presigned URLs. CORS allowlist comes from `CORS_ORIGINS` (`main.ts:43-63`), forbidden `*` and empty in production. There is **no admin web dashboard in this repo** — the allowlist must cover the RN-web dev origin (see `AGENTS.md` preview-origin notes), so the "admin-only" claim was wrong. |

Additional snapshot corrections: the compiled `dist` that fed the claims is git-ignored (`dist/` in `.gitignore`) and stale; `UploadsModule` is imported **twice** in `AppModule`'s imports array (harmless, but sloppy); two health controllers coexist (`common/health.controller.ts` `GET /health` with a DB ping, and `common/health/health.controller.ts` `live`/`ready`) — both registered, both fine.

## 2. Table A — ROUTES (mobile/app ↔ SCREENS.md)

Legend: ✅ mapped & non-trivial · ⚠ mapped but with a defect noted · ➕ route exists with no SCREENS.md entry.

### Auth / onboarding
| Route file | SCREENS.md entry | State |
|---|---|---|
| `(auth)/login.js`, `register.js`, `forgot-password.js` | Login / Register / Forgot password | ✅ |
| `(onboarding)/welcome.js` | Welcome | ✅ |
| `(onboarding)/role.js` | Role selection | ✅ |
| `(onboarding)/verification-gate.js` | Verification gate | ✅ |
| `(onboarding)/verify/id-upload.js` | ID upload | ⚠ `(onboarding)/_layout.js:68` declares `<Stack.Screen name="verify/id-upload" />` — no such route name (child is `verify` with its own `_layout.js`); runtime warning on every onboarding mount. Known defect, trivially fixable. |
| `(onboarding)/verify/phone-otp.js` | Phone OTP | ✅ |
| `(onboarding)/verify/pro-skills.js` | Pro skills | ✅ |
| `(onboarding)/verify/selfie-liveness.js` | Selfie/liveness | ✅ |
| `(onboarding)/verify/review.js` | Verification review | ✅ |

### Client
| Route file | SCREENS.md entry | State |
|---|---|---|
| `(tabs-client)/index.js` | Home | ⚠ no loading/empty/error markers found (see §6) |
| `(tabs-client)/jobs.js`, `activity.js`, `profile.js` | Jobs / Activity / Profile | ✅ (loading+empty+error present) |
| `job/post.js` | Post job | ✅ |
| `job/[id]/index.js` | Job details | ✅ |
| `job/quotes.js` | Quotes | ✅ |
| `job/[id]/checkout.js` | Checkout | ✅ |
| `job/[id]/confirm.js` | Completion confirmation | ✅ |
| `job/[id]/proof.js` | Proof upload | ✅ |
| `dispute/open.js`, `dispute/[id].js` | Dispute | ✅ |
| `settings/index.js`, `settings/queue.js` | Settings / Offline queue | ⚠ `settings/index.js` has no loading/empty/error handling |
| `notifications/index.tsx` | Notifications | ⚠ no loading skeleton; one error/empty branch only |
| `search/index.jsx` | Search | ✅ |
| `chats/index.jsx`, `chats/[id].jsx` | Chat list/detail | ✅ |

### Pro
| Route file | SCREENS.md entry | State |
|---|---|---|
| `(tabs-pro)/jobs-board.js`, `my-bids.js`, `earnings.js`, `bank-account.js` | Jobs board / My bids / Earnings / Bank account | ✅ |
| `(tabs-pro)/index.js` | (Pro home — SCREENS.md has no explicit "Pro home" entry) | ⚠ no loading/empty/error markers found |
| `job/[id]/quote.js` | Quote/bid submission | ✅ |
| `job/[id]/*` (shared) | Job details | ✅ |
| `chats/*` (shared) | Chat list/detail | ✅ |

### Admin
| Route file | SCREENS.md entry | State |
|---|---|---|
| `admin/index.tsx` | Dashboard | ⚠ no loading/empty/error markers found |
| `admin/users.tsx`, `admin/verifications.tsx`, `admin/jobs.tsx`, `admin/reports.tsx` | Users / Verifications / Jobs / Reports | ✅ (each has ≥1 error/empty branch; loading skeletons thin) |
| `admin/ledger.tsx` | — (listed under "Enterprise-priority screens") | ➕ |
| `admin/reconciliation.tsx` | — | ➕ |
| `admin/support.tsx` | — (listed under "Enterprise screens") | ➕ |

### Other routes with no SCREENS.md top-level entry (mostly intentional)
`job/[id]/approve.js`, `payment-pending.js`, `payment-success.js`, `quote-submitted.js`, `job/proof-submitted.js`, `job/escrow.jsx`, `settings/{notifications,payments,security,sessions,sign-out,transactions,delete-account,profile}.js(x)`, `support/{index,new,[id]}`, `app/index.js` (root redirect). All are documented in SCREENS.md's "Enterprise screens added" section or are flow-confirmation screens.

**Screens in SCREENS.md with NO route: none.** Every inventory entry resolves to a route file.
**Routes that are placeholders / dead-ends:** none found that strand the user — confirmation screens (`payment-success.js`, `quote-submitted.js`, `proof-submitted.js`) navigate onward. The admin routes live outside the tab groups; how a non-admin user reaches (or is blocked from) `/admin` was not statically proven — role gating is declared to be server-side (`(onboarding)/_layout.js:38` allow-lists onboarding routes) but `/admin` route guarding needs a runtime check in Phase 1.

## 3. Table B — API (mobile calls ↔ backend endpoints)

Every mobile network call funnels through `typedApi` (`mobile/src/core/api/client.ts`) — including the legacy `src/lib/api.js` facade, which is now just `typedApi` re-exports with session storage attached (`src/lib/api.js:1-8`). Feature services (`src/features/**`) wrap `typedApi` for admin/jobs/payments. Endpoint-by-endpoint:

| Mobile caller | Backend endpoint | State |
|---|---|---|
| `typedApi.auth.{login,register,refresh,logout,forgotPassword,requestOtp,verifyOtp,resetPasswordWithOtp,me,sessions,revokeSession}` | `POST/GET /api/auth/*` (`auth.controller.ts:44-131`) | ✅ all exist |
| `typedApi.profile.{setRole,me,update}` | `POST /api/profiles/role`, `GET /api/profiles/me`, `PATCH /api/profiles/me` (`users.controller.ts:17-32`) | ✅ |
| `typedApi.jobs.*` (list/get/create/quotes/createQuote/accept/cancel) | `GET/POST /api/jobs`, `GET /api/jobs/:id`, `GET|POST /api/jobs/:id/quotes`, `POST /api/jobs/:id/accept-quote`, `POST /api/jobs/:id/cancel` (`jobs.controller.ts:26-80`) | ✅ — list has server-side search + status filter + page/pageSize clamping (`:31-40`) |
| `typedApi.payments.{create,get,mockConfirm,history,payouts,refunds}` | `POST /api/payments`, `GET /api/payments/:id`, `POST /api/payments/:id/mock-confirm`, `GET /api/payments/{history,payouts,refunds}` (`payments.controller.ts:12-36`) | ✅ — mock-confirm guarded against production ( Joi schema forces `STITCH_MODE=real` in production, `app.module.ts`) |
| `typedApi.escrow.{get,confirm}` + proof upload via legacy facade | `GET /api/escrow/:id`, `POST /api/escrow/{proof,proof-photo,confirm-completion}` (`escrow.controller.ts:44-88`) | ✅ |
| `typedApi.disputes.{open,get,list}` | `GET/POST /api/disputes`, `GET /api/disputes/:id` (`disputes.controller.ts:16-31`) | ✅ |
| `typedApi.verification.*` | `GET /api/verification/me`, `POST /api/verification{,/phone-otp,/phone-otp/resend,/submit,/photo}` (`verification.controller.ts:14-22`) | ✅ |
| `typedApi.bank.*` | `GET|POST /api/bank-account` (`bank.controller.ts:15-20`) | ✅ |
| `typedApi.activity.*` + legacy facade | `GET /api/activity{,/list,/earnings,/bids}` (`activity.controller.ts:5-24`) | ✅ |
| `typedApi.notifications.{list,read,readAll,remove,registerDevice}` | `GET /api/notifications`, `PATCH /:id/read`, `PATCH /read-all`, `DELETE /:id`, `POST /devices`, `DELETE /devices{/:id,/current}` (`notifications.controller.ts:9-19`) | ✅ — list envelope `{items, unreadCount, nextCursor}` (`notifications.service.ts:11-20`) matches the corrected mobile type |
| `typedApi.chats.{list,get,create,messages,send,read}` | `GET|POST /api/chats`, `GET|POST /api/chats/:id/messages`, `PATCH /api/chats/:id/read` (`chat.controller.ts:7-15`) | ✅ |
| `typedApi.admin.*` (15 calls incl. ledger, reconciliation, dispute resolutions, verification review, role change) | `admin.controller.ts:12-34` | ✅ |
| `typedApi.support.{list,create,get,reply}` | `support.controller.ts:7-14` | ✅ |
| `typedApi.preferences.{notifications,updateNotifications}` | `preferences.controller.ts:5-10` | ✅ |

**Calls to endpoints that don't exist: none found.** **Endpoints with no mobile caller (candidates):** `DELETE /api/notifications/devices/:id` (mobile uses `devices/current`), `GET /api/activity` feed limit param (used by `activity.js` via facade — verify in Phase 1). **Shape mismatches:** none statically detected — typed client validates with Zod at the boundary; `JobSchema` still has loose spots (`quotes: z.array(z.any())`, `escrow: z.any()`) worth tightening. API.md itself is stale: it omits support, preferences, sessions, devices, escrow detail routes, admin ledger/reconciliation, `PATCH /profiles/me`, `POST /jobs/:id/cancel` — doc update required in Phase 1.

## 4. Table C — DATA (Prisma models ↔ owning module)

All 34 models + 12 enums in `api/prisma/schema.prisma` (17 migrations, latest `20261016120000_money_path_safeguards`):

| Model | Module | API surface |
|---|---|---|
| `User`, `Profile`, `PasswordResetCode`, `RefreshToken` | auth / users | ✅ |
| `Verification`, `VerificationAsset`, `PhoneOtpCode` | verification | ✅ |
| `Job`, `Quote` | jobs (`@@unique([jobId, proId])` enforces one quote per pro+job, schema:168; `@@unique([clientId, clientGeneratedUuid])` schema:150 makes job creation idempotent) | ✅ |
| `PaymentIntent`, `PaymentAttempt`, `RefundTransfer`, `ProviderWebhookEvent` | payments | ✅ |
| `EscrowTransaction`, `Proof`, `PayoutTransfer`, `LedgerEntry`, `LedgerReconciliationSnapshot` | escrow / payments (payout ledger) | ✅ |
| `Dispute` | disputes (+ admin resolution via payout.service) | ✅ |
| `BankAccount` | bank | ✅ |
| `Notification`, `NotificationPreference`, `NotificationOutbox`, `PushDeviceToken` | notifications / preferences / delivery | ✅ |
| `Chat`, `ChatParticipant`, `Message` | chat | ✅ |
| `SupportTicket`, `SupportTicketMessage` | support | ✅ |
| `Activity` | activity | ✅ |
| `AuditEvent` | common/audit | ✅ (written by money/admin transitions) |
| `IdempotencyKey` | common/idempotency | ✅ |

**Models with no API: none** (`NotificationOutbox`/`ProviderWebhookEvent` are internal machinery with cron processors). **API logic with no model: none found.** Seed (`api/prisma/seed.ts`) provides `client@haus.local` / `pro@haus.local` + one demo job.

## 5. Table D — WORKFLOWS (end-to-end traces)

### MONEY — client posts job → … → escrow release
| Step | Evidence | State |
|---|---|---|
| Client posts job | `jobs.controller.ts:42-63` (Idempotency-Key cached response + reused as `clientGeneratedUuid`) → `jobs.service.create` | **WORKING** |
| Verified pro quotes (upsert per pro+job) | schema:168 `@@unique([jobId,proId])`; `jobs.service.ts:215` SERIALIZABLE count+insert concurrency guard; submitted quotes can't be silently repriced | **WORKING** |
| Client accepts quote | `jobs.controller.ts:78-80` (idem key read); `jobs.service.ts:290` "claim the transition first" — single-winner acceptance | **WORKING** |
| Payment intent + checkout | `payments.controller.ts:17`; `payments.service` (8 `$transaction` blocks); `PaymentAttempt` unique external refs; 24h expiry for accepted-unfunded jobs; Stitch adapter real+mock (`stitch.service.ts:28-61`, mock URL `example.invalid`), production forces `STITCH_MODE=real` (Joi, `app.module.ts`) | **WORKING (mock-verified in sandbox; real-Stitch path UNTESTED — needs live credentials)** |
| Webhook confirm | `payments.webhook.controller.ts:27` Svix HMAC over raw body (rawBody preserved `main.ts:23`); `ProviderWebhookEvent` dedupe + payload hash + unmatched-event audit | **WORKING (static; provider untested)** |
| Escrow locks | `EscrowStatus.LOCKED`; proof submit requires LOCKED (`escrow.service.ts:32`) | **WORKING** |
| Pro submits proof | `POST /escrow/proof` + `/proof-photo` → `PROOF_SUBMITTED`, job → `AWAITING_CONFIRMATION` (`escrow.service.ts:53-66`) | **WORKING** |
| Client confirms completion | `POST /escrow/confirm-completion` → `CONFIRMED`, job → `COMPLETED`, payout pending settlement (`escrow.service.ts:87-102`); auto-confirm after `ESCROW_PROOF_REVIEW_HOURS` via cron | **WORKING** |
| Escrow releases | `payout.service` crons (`:32,58,87,118,169,252,455`) — `RELEASED` only after provider-confirmed disbursement; disputes/bank holds block payout; reversal handling + reversing ledger entries | **WORKING (static; provider settlement untested)** |
| Cancel | `jobs.service.ts:232-260` — open/accepted only; funded jobs rejected → payment/dispute workflow; optimistic claim guard | **WORKING** |
| Refund | Only via admin dispute resolution (`admin.controller.ts:31` → `payout.resolveDisputeRefund`); **no client-initiated refund path** | **PARTIAL** (product decision needed: is dispute-only refund intended?) |
| Dispute-while-funded | Dispute blocks payout claim/reconciliation races (`payout.service` guards); chat send blocked during dispute | **WORKING (static)** |

Money math: integer cents throughout; fee = `Math.round(grossCents * basisPoints / 10_000)` (`payout.service.ts:25`) — integer arithmetic, no floats on stored amounts. Fee rate is an explicit env (`PLATFORM_FEE_BPS`) required only when payouts enabled — the product owner must still choose the rate.

### VERIFICATION
Role selection (`POST /profiles/role`) → phone OTP (dev `developmentCode` gated on NODE_ENV, `verification.service.ts:115-118`) → ID + selfie upload (`POST /verification/photo`, `uploads.service.ts`: MIME allow-list, size limit 8MB, JPEG/PNG/WebP, metadata stripping, optional ClamAV streaming scan; short-lived signed URLs only) → pro skills submit → PENDING → admin approve/reject with reason (`admin.controller.ts:33`) → notification via outbox (15s cron, `delivery.service.ts:100`) → pro can quote. **WORKING** (push delivery to a real device is PARTIAL — Expo push send implemented via `exp.host` when a device token is registered, untested end-to-end).

### DISPUTE
Open (`disputes.controller.ts:26`) → evidence (Dispute model fields + job/escrow links) → admin review (`admin.controller.ts:32` OPEN→UNDER_REVIEW with audit) → resolution release / no-action / refund (`:29-31`) → escrow outcome + notifications. **WORKING (static; settlement legs provider-dependent).**

### CHAT
Restricted to client+pro on the accepted quote; serialisable create/send transactions, unread counts, dispute/closed-state enforcement server+UI; completion-time chat closing. **WORKING.**

### NOTIFICATIONS
List `{items, unreadCount, nextCursor}`, read, read-all, delete, device register/remove, preferences with SMS-requires-verified-phone, outbox delivery. **WORKING** (read/read-all/delete/unread-count all present — the request's checklist items exist).

### BANK ACCOUNT
Masked responses only (`accountNumberLast4`; account number encrypted AES with dedicated key), change requires password re-auth + 72h payout hold + old-contact notification (`bank.service.ts:78-86`). **WORKING; PARTIAL on key migration** (legacy `JWT_SECRET` decrypt fallback remains, §1.5).

### EARNINGS / ACTIVITY
`activity/{list,earnings,bids,feed}`, `payments/{history,payouts,refunds}`; pro earnings screen + client transaction history. **WORKING.**

## 6. Hygiene findings

- **TODOs/FIXMEs: zero** in `api/src`, `mobile/src`, `mobile/app`.
- **`console.log`:** one startup line, `api/src/main.ts:107` — acceptable. Production request logging is structured via `RequestLoggerMiddleware` with correlation ids.
- **`as any` at API boundaries: 14** — mostly middleware/plumbing (correlation id attach, rawBody, idempotency JSON round-trip). Controllers widely type `@CurrentUser() u: any` (should be `AuthUser`, which exists). Boundary risk: low but should be typed in Phase 1.
- **Hardcoded URLs:** only legit provider endpoints (Twilio/Resend/Expo/Stitch) and `example.invalid` for the mock checkout. No hardcoded keys; secrets all via env with Joi validation (STITCH/RESEND/TWILIO/JWT/BANK keys).
- **Committed `dist/`:** not present (git-ignored).
- **Screens lacking loading/empty/error states** (heuristic grep, to verify per-screen in Phase 1): `(tabs-pro)/index.js` (Pro home), `admin/index.tsx` (dashboard), `notifications/index.tsx` (no loading skeleton), `settings/index.js`, `settings/payments.tsx`, `settings/delete-account.tsx`. Confirmation screens (`payment-success`, `quote-submitted`, `proof-submitted`) have none but arguably need only the error branch.
- **Routing defect:** `(onboarding)/_layout.js:68` — `Stack.Screen name="verify/id-upload"` matches no route (known warning at every onboarding mount).
- **AppModule:** `UploadsModule` imported twice (`app.module.ts` imports array).
- **Docker:** current branch runs `prisma migrate deploy` before server startup and defines a readiness healthcheck. This must be verified in the built image and deployment platform; production rollout is not yet proven.
- **CI:** `.github/workflows/ci.yml` has since been added on this branch for Prisma validation/generation, API build/tests, and mobile typechecking. No successful run has been verified yet. API lint is not included because the API package does not declare/configure ESLint. There are still zero integration tests against real Postgres and zero E2E tests, so money-path claims remain unverified.
- **Tests:** API has 11 unit spec files (auth refresh, chat, jobs, payments, payout, stitch, support, preferences, uploads, idempotency). **Zero integration tests against real Postgres; zero mobile component tests; zero E2E (no Maestro/Detox config).**
- **Idempotency coverage vs requirement:** header honoured on `POST /jobs` and `POST /jobs/:id/accept-quote` only. `POST /payments`, `POST /escrow/proof`, `POST /escrow/confirm-completion`, `POST /jobs/:id/quotes`, `POST /disputes` rely on natural keys (nonces, unique constraints, status guards) — robust against duplicates but not on the required `Idempotency-Key` contract.
- **Deep links:** `hauspro` scheme declared (`app.json:6`); notification payloads carry job/chat ids and in-app deep links exist; no external-linking config found in `app/_layout.js` — treat as PARTIAL.
- **Throttling vs requirement:** global 120/min + OTP-specific limits only; login/refresh/payment routes need stricter limits.
- **Docs drift:** API.md omits ~15 live endpoints; SCREENS.md has no entries for admin ledger/reconciliation/support (listed only in later sections); the three referenced `docs/*` runbooks don't exist.

## 7. Gap counts by severity

**CRITICAL (blocks a money-handling production release) — 5**
1. CI workflow exists on the current branch, but no passing run is verified; money-path code has not been integration-tested against real Postgres (0 E2E tests).
2. Docker startup runs `prisma migrate deploy`; release safety still depends on validating migrations against a staging-like database and testing rollback/recovery.
3. Idempotency-Key not enforced on all money/job mutations (payments/escrow/disputes/quotes).
4. Bank ciphertext legacy decrypt via `JWT_SECRET` remains; no key-versioning or re-encryption migration.
5. Real-Stitch path completely untested (only mock mode verified); webhook/reconciliation code is provider-claim-based.

**HIGH — 7**
6. Stricter throttling missing on auth/payment routes.
7. Dockerfile defines a readiness healthcheck; deployment platform readiness gating still needs verification.
8. `developmentCode` OTP backdoor in dev/test (gated but one env mistake from exposure).
9. `verify/id-upload` layout defect (warning on every onboarding mount; breaks the declared navigation model).
10. Dead `typedApi` loose spots (`z.any()` for quotes/escrow in `JobSchema`) — boundary validation incomplete for the money objects.
11. External deep-link config absent; admin route gating unproven at runtime.
12. Screens missing loading/empty/error states (6 screens, esp. Pro home and admin dashboard).

**MEDIUM — 6**
13. API.md / SCREENS.md drift (~15 endpoints + admin screens).
14. The three referenced `docs/` runbooks absent.
15. `@CurrentUser() u: any` typing + 14 `as any` casts.
16. `UploadsModule` double import; duplicate health controllers.
17. Legacy `src/lib/api.js` facade still used by 10+ screens (migration policy exists; not finished).
18. Client-initiated refund path absent (dispute-only) — needs product confirmation.

**LOW — 3**
19. `notifications/index.tsx` missing loading skeleton.
20. Dockerfile lacks `HEALTHCHECK`; seed script inserts a new demo job per run (documented, fine for dev).
21. No a11y audit evidence (labels/44pt targets) — unverified rather than confirmed-missing.

## 8. Proposed plan (Phase 1 → Phase 2)

Phase 1 order (money first, per your priority):
1. **CI first** (`.github/workflows/ci.yml`: install, `prisma validate`, build, jest, typecheck, lint, audit) — it then verifies everything after it. Plus docker-compose-based integration tests for the money workflow.
2. **Dockerfile**: add `prisma migrate deploy` entrypoint step + `HEALTHCHECK` (uses `/api/health/ready`).
3. **Idempotency-Key** middleware/service applied to `POST /payments`, `POST /escrow/*`, `POST /jobs/:id/quotes`, `POST /disputes`; 422 on key/body mismatch (service already implements begin/finish/abort).
4. **Bank key migration**: versioned key id + re-encryption migration for legacy ciphertexts; drop the `JWT_SECRET` fallback after.
5. **Throttling** per-route on auth/payment; **remove `developmentCode`** in favour of dev-only delivery logging.
6. Fix `verify/id-upload` layout, `UploadsModule` dup, `@CurrentUser()` typing; tighten `JobSchema` zod.
7. Screen-state completion for the 6 flagged screens + external deep links + runtime admin-gate verification.
8. Docs: `docs/AUDIT.md` (this), `docs/DECISIONS.md`, `docs/PRODUCTION_RUNBOOK.md`, `docs/SECURITY.md`, `docs/ARCHITECTURE_DECISIONS.md`, refreshed `API.md`/`SCREENS.md`.

Phase 2 (each item justified in the PR; stop on product decisions): push notifications end-to-end, admin API completeness (already largely present — verify/extend), RBAC sub-roles, ratings, pro matching, PDF receipts, observability, POPIA/ZAR compliance (will confirm with you), feature flags, localisation.

Two product questions to answer before Phase 1 lands:
- **Refunds**: dispute-only (current) or client-initiated refund window?
- **`developmentCode`**: remove entirely, or keep strictly dev-gated?
