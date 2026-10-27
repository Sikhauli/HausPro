import http from 'k6/http';
import { check, sleep, fail } from 'k6';

const baseUrl = __ENV.API_BASE_URL;
const approved = __ENV.LOAD_TEST_APPROVED === 'true';
const maxVus = Number(__ENV.MAX_VUS || 1000);
const apiPath = __ENV.API_PATH || '/api/health/ready';
const token = __ENV.LOAD_TEST_TOKEN || '';

if (!approved) fail('Set LOAD_TEST_APPROVED=true only after confirming the target is an approved non-production environment.');
if (!baseUrl) fail('API_BASE_URL is required.');
if (!Number.isInteger(maxVus) || maxVus < 1 || maxVus > 10000) fail('MAX_VUS must be an integer between 1 and 10000.');
if (!apiPath.startsWith('/') || apiPath.startsWith('//')) fail('API_PATH must be a path on the approved host.');

let origin;
try { origin = new URL(baseUrl); } catch { fail('API_BASE_URL must be a valid origin URL.'); }
if (origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/') fail('API_BASE_URL must be an origin without credentials, path, query, or fragment.');
const localHost = ['localhost', '127.0.0.1', '::1'].includes(origin.hostname);
if (origin.protocol !== 'https:' && !(localHost && __ENV.ALLOW_INSECURE_LOCAL === 'true')) {
  fail('Remote load tests require HTTPS; insecure HTTP is allowed only for localhost with ALLOW_INSECURE_LOCAL=true.');
}
const target = new URL(apiPath, origin);
if (target.origin !== origin.origin) fail('API_PATH must stay on the approved host.');

export const options = {
  stages: [
    { duration: '1m', target: Math.min(50, maxVus) },
    { duration: '2m', target: Math.min(250, maxVus) },
    { duration: '3m', target: Math.min(1000, maxVus) },
    { duration: '3m', target: maxVus },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500', 'p(99)<1500'],
  },
};

export default function () {
  const headers = { accept: 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const response = http.get(target.toString(), { headers, timeout: '10s', tags: { endpoint: target.pathname } });
  check(response, {
    'response is 2xx': (result) => result.status >= 200 && result.status < 300,
    'response has a body': (result) => result.body !== null && result.body.length > 0,
  });
  sleep(1);
}
