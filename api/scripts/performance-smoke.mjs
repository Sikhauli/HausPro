const baseUrl = process.env.STAGING_API_BASE_URL;
const path = process.env.PERF_TEST_PATH || '/api/health/ready';
const durationSeconds = Number(process.env.PERF_TEST_DURATION_SECONDS || 30);
const concurrency = Number(process.env.PERF_TEST_CONCURRENCY || 5);
const timeoutMs = Number(process.env.PERF_TEST_TIMEOUT_MS || 10_000);
const token = process.env.STAGING_LOAD_TEST_TOKEN;

if (!baseUrl) {
  console.error('STAGING_API_BASE_URL is required (origin only, e.g. https://hauspro-staging.example.com).');
  process.exit(2);
}
let origin;
try {
  origin = new URL(baseUrl);
} catch {
  console.error('STAGING_API_BASE_URL must be a valid URL.');
  process.exit(2);
}
if (origin.protocol !== 'https:') {
  console.error('Refusing to load test a non-HTTPS target.');
  process.exit(2);
}
if (origin.username || origin.password || origin.search || origin.hash) {
  console.error('STAGING_API_BASE_URL must be an origin/base URL without credentials, query, or fragment.');
  process.exit(2);
}
if (!Number.isInteger(durationSeconds) || durationSeconds < 5 || durationSeconds > 120) {
  console.error('PERF_TEST_DURATION_SECONDS must be an integer between 5 and 120.');
  process.exit(2);
}
if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 10) {
  console.error('PERF_TEST_CONCURRENCY must be an integer between 1 and 10.');
  process.exit(2);
}
if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30_000) {
  console.error('PERF_TEST_TIMEOUT_MS must be an integer between 1000 and 30000.');
  process.exit(2);
}
if (!path.startsWith('/') || path.startsWith('//')) {
  console.error('PERF_TEST_PATH must be an absolute path on the staging host.');
  process.exit(2);
}

const target = new URL(path, origin);
if (target.origin !== origin.origin) {
  console.error('PERF_TEST_PATH must stay on the staging origin.');
  process.exit(2);
}

const samples = [];
let transportErrors = 0;
let non2xx = 0;
let clientErrors = 0;
let serverErrors = 0;
let inFlight = 0;
let maxInFlight = 0;

function percentile(sorted, fraction) {
  if (!sorted.length) return null;
  return sorted[Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1)];
}

async function request() {
  const start = performance.now();
  inFlight += 1;
  maxInFlight = Math.max(maxInFlight, inFlight);
  try {
    const headers = { accept: 'application/json' };
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(target, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'error',
    });
    // Consume the body so latency includes the full response and the connection can be reused.
    await response.arrayBuffer();
    const latencyMs = performance.now() - start;
    samples.push({ latencyMs, status: response.status });
    if (response.status < 200 || response.status >= 300) non2xx += 1;
    if (response.status >= 400 && response.status < 500) clientErrors += 1;
    if (response.status >= 500) serverErrors += 1;
  } catch (error) {
    samples.push({ latencyMs: performance.now() - start, status: 0 });
    transportErrors += 1;
    console.error(`request error: ${error instanceof Error ? error.name : 'unknown'}`);
  } finally {
    inFlight -= 1;
  }
}

async function main() {
  console.log(JSON.stringify({
    event: 'load_test_start',
    target: target.pathname,
    durationSeconds,
    concurrency,
    timeoutMs,
    timestamp: new Date().toISOString(),
  }));

  // Warm-up requests are excluded from the measured distribution.
  await Promise.all(Array.from({ length: concurrency }, () => request()));
  samples.length = 0;
  transportErrors = 0;
  non2xx = 0;
  clientErrors = 0;
  serverErrors = 0;
  inFlight = 0;
  maxInFlight = 0;

  const measuredStart = Date.now();
  const measuredDeadline = measuredStart + durationSeconds * 1000;
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (Date.now() < measuredDeadline) await request();
  }));

  const latencies = samples.map(sample => sample.latencyMs).sort((a, b) => a - b);
  const count = samples.length;
  const result = {
    event: 'load_test_result',
    target: target.pathname,
    durationSeconds,
    concurrency,
    totalRequests: count,
    throughputRps: Number((count / ((Date.now() - measuredStart) / 1000)).toFixed(2)),
    p50Ms: Number(percentile(latencies, 0.50)?.toFixed(2) ?? 0),
    p95Ms: Number(percentile(latencies, 0.95)?.toFixed(2) ?? 0),
    p99Ms: Number(percentile(latencies, 0.99)?.toFixed(2) ?? 0),
    minMs: Number((latencies[0] ?? 0).toFixed(2)),
    maxMs: Number((latencies.at(-1) ?? 0).toFixed(2)),
    non2xx,
    clientErrors4xx: clientErrors,
    serverErrors5xx: serverErrors,
    transportErrors,
    errorRatePercent: count ? Number((((non2xx + transportErrors) / count) * 100).toFixed(2)) : 100,
    maxInFlight,
    measuredAt: new Date().toISOString(),
  };
  console.log(JSON.stringify(result, null, 2));
  if (count === 0 || transportErrors > 0 || non2xx > 0) process.exitCode = 1;
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Load test failed');
  process.exitCode = 1;
});
