import { ENV } from './env';
import { Platform } from 'react-native';
import { secureSession } from '../core/storage/secureSession';
import { emitSessionExpired } from './sessionEvents';

let refreshPromise = null;
const AUTH_ENDPOINTS_WITHOUT_REFRESH = /^\/auth\/(login|register|refresh|logout|forgot-password|otp\/.*)$/;
const isFormData = (value) => typeof FormData !== 'undefined' && value instanceof FormData;

async function parse(response) {
  const text = await response.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}

function makeError(body, status) {
  const error = new Error(body?.message || `Request failed (${status})`);
  error.status = status;
  error.code = body?.code || 'API_ERROR';
  error.body = body;
  error.correlationId = body?.correlationId;
  error.userMessage = body?.message || 'Something went wrong. Please try again.';
  return error;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const callerSignal = options.signal;
  const abortFromCaller = () => controller.abort();

  if (callerSignal?.aborted) abortFromCaller();
  else callerSignal?.addEventListener('abort', abortFromCaller, { once: true });

  // Always use our own signal so the timeout still applies when callers provide
  // cancellation. Forward caller cancellation instead of silently disabling timeout.
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
    callerSignal?.removeEventListener('abort', abortFromCaller);
  }
}

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refreshToken = await secureSession.getRefreshToken();
      if (!refreshToken) {
        const error = new Error('No refresh token');
        error.status = 401;
        error.code = 'NO_REFRESH_TOKEN';
        throw error;
      }
      let response;
      try {
        response = await fetchWithTimeout(`${ENV.apiUrl}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken, devicePlatform: ['ios', 'android'].includes(Platform.OS) ? Platform.OS : 'web' }),
        });
      } catch (error) {
        // Network/timeout failures are transient; keep the refresh token for retry.
        throw error;
      }
      const body = await parse(response);
      if (!response.ok) {
        const error = makeError(body, response.status);
        if (response.status === 401 || response.status === 403) error.invalidRefreshToken = true;
        throw error;
      }
      if (!body?.accessToken || !body?.refreshToken) {
        const error = new Error('Refresh response did not contain a complete token pair');
        error.code = 'INVALID_REFRESH_RESPONSE';
        throw error;
      }
      await secureSession.set(body.accessToken, body.refreshToken);
      return body.accessToken;
    })().finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

export async function apiFetch(path, options = {}, retry = 0) {
  const token = await secureSession.getAccessToken();
  const headers = new Headers(options.headers || {});
  if (!isFormData(options.body)) headers.set('Content-Type', headers.get('Content-Type') || 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (path.startsWith('/admin/') && !path.startsWith('/admin/mfa/')) {
    const adminMfaToken = await secureSession.getAdminMfaToken();
    if (adminMfaToken) headers.set('X-Admin-MFA-Token', adminMfaToken);
  }
  if (!headers.has('X-Correlation-Id')) headers.set('X-Correlation-Id', `mobile-${Date.now()}-${Math.random().toString(16).slice(2)}`);

  let response;
  try {
    response = await fetchWithTimeout(`${ENV.apiUrl}${path}`, { ...options, headers });
  } catch (error) {
    if (error?.name === 'AbortError') {
      const timeoutError = new Error('The request timed out. Check your connection and try again.');
      timeoutError.code = 'REQUEST_TIMEOUT';
      throw timeoutError;
    }
    throw error;
  }

  if (response.status === 401 && retry === 0 && !AUTH_ENDPOINTS_WITHOUT_REFRESH.test(path)) {
    try {
      await refreshAccessToken();
      return apiFetch(path, options, 1);
    } catch (error) {
      // Only invalidate local credentials when the server definitively rejects them.
      if (error?.invalidRefreshToken || error?.code === 'NO_REFRESH_TOKEN') {
        await secureSession.clear();
        emitSessionExpired();
      }
      throw error;
    }
  }

  const body = await parse(response);
  if (!response.ok) throw makeError(body, response.status);
  return { data: body, status: response.status };
}
