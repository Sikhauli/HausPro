# Staging deployment and Redis

## Render staging environment

Configure these values on the **staging API service** in Render (Dashboard → service → Environment), not in source control:

- `NODE_ENV=production`
- `DB_QUERY_METRICS=true` while collecting the staging performance baseline
- `REDIS_URL` = the Layerbase native connection string (`redis://` or preferably `rediss://`)
- Keep the existing required production variables configured: database, JWT/bank/upload secrets, CORS, object storage, malware scanning, and delivery-provider settings.

Use the Layerbase connection string as a Render **secret environment variable**. Never commit it to `.env.example`, workflow YAML, issue comments, or logs. If the password contains URL-reserved characters, Layerbase's URL must percent-encode them. Use `rediss://` when the provider supports TLS; the client validates the TLS certificate.

The API's cache is optional and best-effort. When Redis is unreachable, cache reads miss and cache writes are skipped; API requests continue without Redis. Connection credentials and command arguments are not logged. Redis REST variables remain supported for existing deployments, but `REDIS_URL` takes precedence when both are set.

## GitHub Actions → Render CD

In GitHub → Settings → Environments → `staging`, configure:

- Secret `RENDER_STAGING_DEPLOY_HOOK_URL`: the staging service's Render deploy hook URL.
- Variable `STAGING_API_BASE_URL`: the public HTTPS origin of the staging API, without a path.
- Optional secret `STAGING_LOAD_TEST_TOKEN`: bearer token if the selected test route requires authentication.

The staging job runs after API and mobile CI pass, only for branch `base44/setup-3022c47c`, and can also be started with **Actions → CI → Run workflow**. It triggers Render, waits for `/api/health/ready`, then runs the bounded 30-second, five-worker health-endpoint smoke test. This is a low-impact smoke test, not a substitute for a separately scheduled load test against representative read routes.

## Performance baseline

With `DB_QUERY_METRICS=true`, Render logs include JSON records:

- `http_request`: method, matched route, status, request duration, uptime, first-request-after-boot indicator, and correlation ID.
- `db_query`: query duration and Prisma target metadata only; SQL text and parameters are intentionally omitted.

Export the staging logs during normal use and the controlled test window. Group `http_request` records by route/method and calculate p50/p95 latency and 4xx/5xx rates. Correlate requests and nearby `db_query` records by timestamp; query logs do not currently include a request correlation ID, so timing correlation is approximate rather than exact.
