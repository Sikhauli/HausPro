import Constants from 'expo-constants';
import { Platform } from 'react-native';

const runtimeEnvironment = (process.env.EXPO_PUBLIC_ENV || 'development').trim().toLowerCase();

function resolveApiUrl() {
  const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim();

  if (runtimeEnvironment === 'production') {
    if (!configuredUrl) throw new Error('Set EXPO_PUBLIC_API_URL before building the production app.');
    if (!configuredUrl.startsWith('https://') || /localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(configuredUrl)) {
      throw new Error('Production EXPO_PUBLIC_API_URL must use HTTPS and cannot point to localhost.');
    }
    const normalizedUrl = configuredUrl.replace(/\/+$/, '');
    if (!normalizedUrl.endsWith('/api')) throw new Error('Production EXPO_PUBLIC_API_URL must include the /api prefix.');
    return normalizedUrl;
  }

  if (configuredUrl) return configuredUrl.replace(/\/$/, '');
  if (Platform.OS === 'web') return 'http://localhost:3000/api';

  const hostUri = Constants.expoConfig?.hostUri || Constants.expoGoConfig?.debuggerHost || '';
  const host = hostUri.split(':')[0];
  if (host) return `http://${host}:3000/api`;

  return 'http://localhost:3000/api';
}

export const ENV = {
  apiUrl: resolveApiUrl(),
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  env: runtimeEnvironment,
};

export function assertEnv() {
  if (!ENV.apiUrl) throw new Error('API URL could not be resolved');
}
