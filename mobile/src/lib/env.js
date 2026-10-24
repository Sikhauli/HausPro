import Constants from 'expo-constants';
import { Platform } from 'react-native';

function resolveApiUrl() {
  // 1. Explicit override always wins (mobile/.env)
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }

  // On web, the browser runs on the same machine as the API.
  // Use localhost — same origin, no CORS preflight for the network path.
  if (Platform.OS === 'web') {
    return 'http://localhost:3000/api';
  }

  // On native, derive the API host from Metro's packager host.
  // This is the Mac's LAN IP as seen by the phone.
  const hostUri =
    Constants.expoConfig?.hostUri ||
    Constants.expoGoConfig?.debuggerHost ||
    '';
  const host = hostUri.split(':')[0];
  if (host) return `http://${host}:3000/api`;

  // Fallback when Metro host isn't available
  return Platform.OS === 'android'
    ? 'https://hauspro.onrender.com/api'
    : 'http://localhost:3000/api';
}

export const ENV = {
  apiUrl: resolveApiUrl(),
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  env: process.env.EXPO_PUBLIC_ENV || 'development',
};

export function assertEnv() {
  if (!ENV.apiUrl) throw new Error('API URL could not be resolved');
}