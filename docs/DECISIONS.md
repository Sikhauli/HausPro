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
