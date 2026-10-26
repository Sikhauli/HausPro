# HausPro API performance and deployment

## What was slow in the existing code

- `JobsService.list()` runs a paginated query and a total-count query, loads related quotes/assets, and signs every asset URL on every request.
- The API had no read cache, so repeated dashboard/job-list refreshes repeatedly hit PostgreSQL.
- On a free/sleeping web instance, cold starts can dominate first-request latency. Nginx cannot fix an instance that has not started yet.
- Supabase pooler settings and database round-trip time can dominate API latency even when the Node process is healthy.

## Baseline measurements

Every HTTP request emits a structured `metric=http_request` log containing the matched route template, status, duration, process uptime, and a first-request-after-boot marker. The marker is a cold-start signal, not proof by itself: correlate it with platform instance/start logs. Query strings and SQL parameters are intentionally not logged.

Enable `DB_QUERY_METRICS=true` in the API environment to emit `metric=db_query` records with Prisma query duration and target metadata. It is disabled by default to avoid unnecessary logging overhead. Do not add SQL parameters or raw request bodies to logs.

Use your hosting log aggregation/observability tooling to calculate p50 and p95 by route and status over a defined window. Compare the same traffic mix before and after a change; separate first requests after boot from warm requests. Correlate slow HTTP requests with DB query timing and external provider latency. These logs expose per-request timings; p50/p95 are calculated by the log/metrics backend rather than guessed from one request.

## Redis cache

The API has an optional short-lived Redis cache for `GET /api/jobs`. It is keyed by a hash of user ID, role, page, page size, search and status; one user's result is never intentionally reused for another user. TTL is three seconds to reduce repeated database reads without keeping job-state data stale for long. Redis failures/timeouts are fail-open: the request falls back to PostgreSQL.

For Render, provision a managed Redis service with a Redis REST endpoint and add these environment variables to the API service. Layerbase Redis exposes both a native TLS connection string and an Upstash-compatible REST endpoint/token. This API adapter uses the REST interface so it works with Node's built-in HTTPS fetch and avoids the Layerbase native-protocol TLS SNI requirement. In the Layerbase dashboard, open the Redis database → Connect and copy the **REST URL** and **REST token** (not the `rediss://` native connection string):

- `REDIS_REST_URL`: HTTPS REST endpoint, without a trailing slash if possible.
- `REDIS_REST_TOKEN`: bearer token for that endpoint.

Do not put the token in the repository or mobile app. If either variable is missing, caching is disabled. If Redis is down, API reads still work, but without the cache.

This adapter uses the managed Redis REST interface; it does not speak the raw Redis TCP protocol. A plain `redis://` or `rediss://` URL is not a valid value for `REDIS_REST_URL`.

## Staging deployment and controlled load test

The CI workflow includes a staging CD job that runs only after the API and mobile checks pass on pushes to `base44/setup-3022c47c`. It triggers the Render staging deploy hook, waits for `/api/health/ready`, then runs a bounded GET-only smoke test (5 concurrent workers for 30 seconds) against that readiness endpoint. The script prints throughput, p50/p95/p99 latency, 4xx/5xx counts, transport errors, and error rate. This is a low-impact infrastructure baseline, not a substitute for load testing authenticated business endpoints with representative data.

Configure a GitHub Environment named `staging`:
- Environment variable `STAGING_API_BASE_URL`: the staging API origin only, e.g. `https://your-staging-service.onrender.com` (no trailing slash and no `/api` suffix).
- Environment secret `RENDER_STAGING_DEPLOY_HOOK_URL`: the Render deploy hook URL for the **staging** service only.
- Optional environment secret `STAGING_LOAD_TEST_TOKEN`: bearer token only if you later configure a safe, read-only authenticated load-test route. Do not use production user tokens.

On the Render staging API service, set `DB_QUERY_METRICS=true`. Set `REDIS_REST_URL` and `REDIS_REST_TOKEN` from Layerbase's Redis **REST** connection panel. Keep secrets in Render/GitHub environment settings; never commit them. The CD job is skipped when `STAGING_API_BASE_URL` is not configured. It will fail clearly if the URL is configured but the Render deploy hook secret is missing.

The smoke-test script can also be run manually from the repository root with Node 22 or newer:
```sh
STAGING_API_BASE_URL=https://your-staging-service.onrender.com node api/scripts/performance-smoke.mjs
```
It defaults to `GET /api/health/ready`, 30 seconds, and concurrency 5. Set `PERF_TEST_PATH` only to a safe, read-only staging endpoint. Never point the load test at production.

## Nginx

`deploy/nginx/default.conf.template` and `deploy/docker-compose.yml` provide an optional self-hosted reverse-proxy stack. Nginx uses upstream keep-alive, JSON compression, response buffering, conservative timeouts, and a larger body limit only for the existing job-image upload route. It deliberately does not cache authenticated API responses.

Render already places a managed proxy/load balancer in front of web services. Do not put this Nginx container inside the existing Render API image just to add another hop. On Render, use its normal web-service port binding; use this Nginx stack when hosting the API yourself or when you explicitly deploy Nginx as a separate proxy service. If exposed publicly, terminate TLS at a trusted edge/proxy and set `TRUST_PROXY_HOPS` to the exact number of trusted proxies in front of NestJS.

## PostgreSQL / Prisma settings

For a single small API instance, start with a modest pool and measure before increasing it. For Supabase's transaction pooler on port 6543, the application URL commonly needs the provider's pooler parameters and a small `connection_limit` (for example, 5); use a session/direct connection through `DIRECT_URL` for migrations where available. Avoid `connection_limit=1` for a request-driven API unless there is a measured reason.

Do not copy credentials from logs or source control. Rotate any database password that has ever been pasted into a public issue, chat, or commit.

## Render settings that affect latency

1. Use a paid always-on instance if first-request latency from sleeping/cold starts is unacceptable.
2. Keep `PORT` assigned by Render and bind NestJS to `0.0.0.0` (already implemented in `src/main.ts`).
3. Keep `/api/health/ready` as the readiness check; it verifies database connectivity.
4. Monitor the existing HTTP request logs' `durationMs` field and compare p50/p95 latency before and after enabling Redis.
5. Measure database query duration and response payload size before making broad indexes or caching changes. Avoid caching payment, escrow, verification, profile, notification or other user-specific state without a dedicated invalidation/security design.

## Rollout

1. Deploy with Redis variables absent first; API behavior remains unchanged.
2. Add the managed Redis REST URL/token in the hosting dashboard and redeploy.
3. Confirm logs do not report Redis unavailable, then compare repeated `GET /api/jobs` timings.
4. For self-hosted Docker, copy `.env.example` to `.env`, configure production secrets, then run `docker compose -f deploy/docker-compose.yml up --build -d` from the `api` directory. The compose stack exposes Nginx on port 8080 by default.
