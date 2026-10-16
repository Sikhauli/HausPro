// src/lib/supabase.js
import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { storage } from './storageAdapter';
import { ENV, assertEnv } from './env';

assertEnv();

/* -------------------------------------------------------------------------- */
/*                     Platform-aware secure storage adapter                  */
/* -------------------------------------------------------------------------- */

/**
 * iOS/Android → expo-secure-store (Keychain / Keystore, encrypted).
 * Web         → localStorage (no native secure storage on web; SSL-only).
 *
 * SSR guard: on the server during web export there is no `window`,
 * so we no-op rather than throw.
 */
export const ExpoSecureStoreAdapter = {
  async getItem(key) {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return null;
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    }
    try {
      return await storage.getItem(key);
    } catch {
      return null;
    }
  },

  async setItem(key, value) {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Quota exceeded or storage disabled — nothing safe to do here.
      }
      return;
    }
    try {
      await storage.setItem(key, value);
    } catch {
      // Keychain/Keystore errors are non-fatal for auth persistence.
    }
  },

  async removeItem(key) {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.removeItem(key);
      } catch {
        // ignore
      }
      return;
    }
    try {
      await storage.removeItem(key);
    } catch {
      // ignore
    }
  },
};

/* -------------------------------------------------------------------------- */
/*                                 Supabase                                   */
/* -------------------------------------------------------------------------- */

export const supabase = createClient(ENV.supabaseUrl, ENV.supabaseAnonKey, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  global: {
    headers: { 'x-client-env': ENV.env },
  },
});