import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Platform-aware key-value storage.
 * - Native (iOS/Android): expo-secure-store (Keychain / Keystore, encrypted)
 * - Web: window.localStorage (no native secure storage on web)
 */

export const storage = {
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
      return await SecureStore.getItemAsync(key);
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
        // Quota exceeded or storage disabled
      }
      return;
    }
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {
      // Keychain/Keystore failure — non-fatal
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
      await SecureStore.deleteItemAsync(key);
    } catch {
      // ignore
    }
  },
};