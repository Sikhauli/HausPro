# Decisions

Running log of engineering decisions made outside the obvious. Each entry: context → decision → consequence.

## D1 — Working branch (2026-10-22, Phase 0)
- **Context:** The Phase-0 brief requires a `feature/enterprise-completion` branch cut from `staging`. This workspace is a Base44-managed clone where the platform commits and pushes to a single working branch (`base44/setup-3022c47c`); switching branches is not possible here.
- **Decision:** Do all work on the working branch; the PR is opened from it. Never push to `staging`/`main` (also enforced by the platform).
- **Consequence:** The eventual PR's base may need adjusting to target `staging` at merge time; branch policy is otherwise unchanged.

## D2 — Phase 0 is read-only (2026-10-22)
- **Context:** Rule 2 forbids product-code changes before the audit is committed.
- **Decision:** Phase 0 produced documentation only (`docs/AUDIT.md`, this file). No `api/` or `mobile/` source was modified.
- **Consequence:** All code fixes land in Phase 1 commits.

## D3 — Audit method limits (2026-10-22)
- **Context:** The audit is a static read plus targeted greps; no dependency-backed typecheck/build/test was run in Phase 0 (the sandbox stack runs, but full CI-equivalent runs are Phase 1's first deliverable).
- **Decision:** Workflow verdicts in `docs/AUDIT.md` cite code evidence and mark provider-dependent legs (real Stitch, push delivery) as untested rather than "working".
- **Consequence:** Phase 1 begins by making CI prove what the audit could only read.

## D4 — Job work-images & quote time-estimates (2026-10-22)
- **Context:** Clients could not attach reference photos when posting a job; quotes carried no time estimate, so clients compared price only.
- **Decision:** `JobAsset` model + `POST /jobs/:id/images` (client-owned jobs only, JPEG/PNG/WebP, 6-image cap) and an optional `estimatedHours` on `Quote` (idempotent re-quotes update in place, `Idempotency-Key` protected). The mobile post-job screen picks photos with `expo-image-picker`; the quote screen collects an optional estimate.
- **Consequence:** DB migration `20261022223639_job_assets_portfolio_quotes`. Assets are served only via short-lived signed URLs; the job detail screen renders a tappable gallery and quote cards show the estimate.

## D5 — Professional portfolios (2026-10-22)
- **Context:** Pros had no way to showcase previous work, forcing clients to judge on price alone.
- **Decision:** `PortfolioItem` model + `PortfolioModule` (`GET /portfolio/me`, `GET /portfolio/pro/:proId` any authenticated user; `POST /portfolio` and `DELETE /portfolio/:id` PRO-only, owner-checked, 24-item cap, same upload hardening as verification assets). One screen serves both modes: `/portfolio/[proId]` shows the add/remove form to the owner and a read-only gallery to everyone else. Entry points: "View portfolio" on quote cards (quotes list) and "My portfolio" in Settings for pros.
- **Consequence:** Portfolio photos are storage paths signed per-read; nothing is publicly listable.

## D6 — Verification flow documented as a design (2026-10-22)
- **Context:** The verification wizard already worked end-to-end (gate → ID → selfie → phone OTP → skills → review → admin decision) but existed only as code.
- **Decision:** Capture the flow, statuses and hardening in `docs/VERIFICATION-FLOW.md` as the reference design, rather than re-plumbing working screens. The dev OTP remains response-exposed only under `NODE_ENV ∈ {development, test}` **and** `DEV_EXPOSE_OTP=true` (forced false in production).
- **Consequence:** Future verification changes (e.g. automated ID checks) have a stated contract to evolve against.
