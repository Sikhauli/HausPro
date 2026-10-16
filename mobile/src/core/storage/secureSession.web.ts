const ACCESS = 'haus.accessToken';
const REFRESH = 'haus.refreshToken';

// localStorage is synchronous, but we keep the same async API
// so callers don't care which platform they're on.
export const secureSession = {
  async getAccessToken() {
    return typeof window !== 'undefined' ? window.localStorage.getItem(ACCESS) : null;
  },
  async getRefreshToken() {
    return typeof window !== 'undefined' ? window.localStorage.getItem(REFRESH) : null;
  },
  async set(accessToken: string, refreshToken: string) {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(ACCESS, accessToken);
    window.localStorage.setItem(REFRESH, refreshToken);
  },
  async clear() {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(ACCESS);
    window.localStorage.removeItem(REFRESH);
  },
};