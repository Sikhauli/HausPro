// mobile/src/lib/errors.js

/* -------------------------------------------------------------------------- */
/*                                 HausError                                  */
/* -------------------------------------------------------------------------- */

/**
 * Application error with a user-safe message and a classification code.
 * Every error crossing a service boundary should be a HausError.
 */
export class HausError extends Error {
  /**
   * @param {string} message      - Developer-facing message (for logs)
   * @param {string} userMessage  - User-facing message (safe to display)
   * @param {string} code         - Error code: UNAUTHORIZED | CONFLICT | VALIDATION | SERVER | NETWORK | UNKNOWN
   * @param {boolean} retryable   - Whether the operation can be safely retried
   */
  constructor(message, userMessage = 'We could not complete that action.', code = 'UNKNOWN', retryable = false) {
    super(message);
    this.name = 'HausError';
    this.userMessage = userMessage;
    this.code = code;
    this.retryable = retryable;
    // Ensure `instanceof HausError` works after Babel transpilation.
    Object.setPrototypeOf(this, HausError.prototype);
  }
}

/* -------------------------------------------------------------------------- */
/*                               toHausError                                  */
/* -------------------------------------------------------------------------- */

/**
 * Normalize any thrown value into a HausError.
 * Handles:
 *  - HTTP errors thrown by api.js (have .status, .body, .correlationId)
 *  - Network failures from fetch (TypeError 'Network request failed')
 *  - Already-wrapped HausErrors (idempotent)
 *  - Anything else (falls back to UNKNOWN)
 */
export function toHausError(error, fallback = 'We could not complete that action.') {
  if (error instanceof HausError) return error;

  const status = error?.status;
  const bodyMessage = error?.body?.message ?? error?.message;

  if (status === 401) {
    return new HausError(
      bodyMessage || 'Unauthorized',
      bodyMessage || 'Please sign in again.',
      'UNAUTHORIZED',
      false,
    );
  }

  if (status === 403) {
    return new HausError(
      bodyMessage || 'Forbidden',
      'You don’t have permission for this action.',
      'FORBIDDEN',
      false,
    );
  }

  if (status === 404) {
    return new HausError(
      bodyMessage || 'Not found',
      'That item no longer exists.',
      'NOT_FOUND',
      false,
    );
  }

  if (status === 409) {
    return new HausError(
      bodyMessage || 'Conflict',
      bodyMessage || 'An account with that identifier already exists.',
      'CONFLICT',
      false,
    );
  }

  if (status === 400 || status === 422) {
    // NestJS ValidationPipe returns `message` as either a string or an array.
    const msg = Array.isArray(bodyMessage) ? bodyMessage[0] : bodyMessage;
    return new HausError(
      msg || 'Validation error',
      msg || 'Please check your input.',
      'VALIDATION',
      false,
    );
  }

  if (status === 429) {
    return new HausError(
      bodyMessage || 'Rate limited',
      'Too many attempts. Please wait a moment.',
      'RATE_LIMIT',
      true,
    );
  }

  if (typeof status === 'number' && status >= 500) {
    return new HausError(
      bodyMessage || 'Server error',
      'Something went wrong on our side. Please try again.',
      'SERVER',
      true,
    );
  }

  // True transport failure from fetch/React Native.
  if (error?.name === 'TypeError' && /network request failed/i.test(String(error?.message))) {
    return new HausError(
      'Network request failed',
      'You appear to be offline. Check your connection and try again.',
      'NETWORK',
      true,
    );
  }

  // Timeout via AbortController.
  if (error?.name === 'AbortError') {
    return new HausError(
      'Request aborted',
      'The request took too long. Please try again.',
      'TIMEOUT',
      true,
    );
  }

  return new HausError(
    String(error?.message || error || 'Unknown error'),
    fallback,
    'UNKNOWN',
    false,
  );
}