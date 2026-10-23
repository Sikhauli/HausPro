# Verification flow — design & wiring

This document is the reference design for the professional (pro) verification
flow implemented across `api/src/verification` and `mobile/app/(onboarding)`.

## Goals

1. **Trust before money.** Only verified professionals can quote; escrow,
   payouts and quoting gates all read `profile.verificationStatus`.
2. **Friction where it matters, none where it doesn't.** Five short steps,
   each independently resumable; the wizard can be skipped and re-entered.
3. **Server-authoritative state.** The client renders progress, the server
   decides it. No step trusts client-side claims (e.g. liveness is captured
   client-side but decided server-side on review).

## Statuses (Prisma `VerificationStatus`)

`UNVERIFIED → PENDING_REVIEW → VERIFIED | REJECTED`

The same enum is mirrored on `Profile.verificationStatus`, which every
money-path and quote-path guard reads. A `VERIFIED` user cannot re-submit or
re-upload (409). Same-role / same-state writes are idempotent, so every step
is safe to retry.

## The wizard (screen → API)

| # | Screen | Action | Endpoint |
|---|--------|--------|----------|
| 0 | `verification-gate.js` | Value pitch + entry (skippable → `/(onboarding)/welcome`) | — |
| 1 | `verify/id-upload.js` | Government ID front (+ back) | `POST /api/verification/photo` (`kind=ID`, `side` front/back) |
| 2 | `verify/selfie-liveness.js` | Selfie capture; server makes the liveness decision at review | `POST /api/verification/photo` (`kind=SELFIE`) |
| 3 | `verify/phone-otp.js` | Hashed, expiring OTP; resend throttled | `POST /api/verification/phone-otp` (+ `/resend`) |
| 4 | `verify/pro-skills.js` | Skills + submit for review | `POST /api/verification/submit` → status `PENDING_REVIEW` |
| 5 | `verify/review.js` | Confirmation of submitted state | `GET /api/verification/me` |

An admin approves or rejects with a reason via `admin.controller.ts`;
notification of the outcome goes through the outbox (15s cron,
`delivery.service.ts`).

## Hardening

- **Uploads** (`uploads.service.ts`): MIME allow-list (JPEG/PNG/WebP), magic-byte
  signature check, 8 MB limit, EXIF/metadata stripping, optional ClamAV scan;
  stored outside the web root and served only via short-lived signed URLs.
- **OTP**: codes are hashed (bcrypt) and expire; the code is returned in the
  response body **only** when `NODE_ENV ∈ {development, test}` **and**
  `DEV_EXPOSE_OTP === 'true'` (forced false in production). Rate limits:
  OTP endpoints 10/min, resend 3/min on top of the global 120/min guard.
- **Route guards**: quote submission, escrow and payout paths all require
  `VERIFIED`; the gate screens are plain wizard steps with no authorization
  decisions of their own.

## Verification of the flow itself

Sign in as the seeded pro (`pro@haus.local` / `Password123!`), open the
verification gate, then walk the wizard. In development with
`DEV_EXPOSE_OTP=true` the phone-OTP screen receives the code in the API
response; without it the code is only in the server logs. Confirm the
profile status shows `PENDING_REVIEW` on `review.js`, then approve via the
admin verification screen and check the pro can quote.
