import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'haus.accessToken';
const REFRESH_TOKEN_KEY = 'haus.refreshToken';
const ADMIN_MFA_TOKEN_KEY = 'haus.adminMfaToken';
const ADMIN_MFA_EXPIRES_AT_KEY = 'haus.adminMfaTokenExpiresAt';

const secureSession = {
  getAccessToken(): Promise<string | null> {
    return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  },

  getRefreshToken(): Promise<string | null> {
    return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  },

  async set(
    accessToken: string,
    refreshToken: string,
  ): Promise<void> {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken, {
        keychainAccessible:
          SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      }),
      SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken, {
        keychainAccessible:
          SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      }),
    ]);
  },

  async setAdminMfaToken(token: string, expiresInSeconds: number): Promise<void> {
    const expiresAt = Date.now() + Math.max(0, expiresInSeconds) * 1000;
    await Promise.all([
      SecureStore.setItemAsync(ADMIN_MFA_TOKEN_KEY, token, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
      SecureStore.setItemAsync(ADMIN_MFA_EXPIRES_AT_KEY, String(expiresAt), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
    ]);
  },

  async getAdminMfaToken(): Promise<string | null> {
    const [token, expiresAtValue] = await Promise.all([
      SecureStore.getItemAsync(ADMIN_MFA_TOKEN_KEY),
      SecureStore.getItemAsync(ADMIN_MFA_EXPIRES_AT_KEY),
    ]);
    const expiresAt = Number(expiresAtValue);
    if (!token || !Number.isFinite(expiresAt) || Date.now() >= expiresAt) {
      await Promise.all([
        SecureStore.deleteItemAsync(ADMIN_MFA_TOKEN_KEY),
        SecureStore.deleteItemAsync(ADMIN_MFA_EXPIRES_AT_KEY),
      ]);
      return null;
    }
    return token;
  },

  async clearAdminMfaToken(): Promise<void> {
    await Promise.all([
      SecureStore.deleteItemAsync(ADMIN_MFA_TOKEN_KEY),
      SecureStore.deleteItemAsync(ADMIN_MFA_EXPIRES_AT_KEY),
    ]);
  },

  async clear(): Promise<void> {
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
      SecureStore.deleteItemAsync(ADMIN_MFA_TOKEN_KEY),
      SecureStore.deleteItemAsync(ADMIN_MFA_EXPIRES_AT_KEY),
    ]);
  },
};

export { secureSession };
