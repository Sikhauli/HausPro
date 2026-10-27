import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { useAuth } from '../src/providers/AuthProvider';
import { typedApi } from '../src/core/api/client';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ThemeProvider, useAppTheme } from '../src/theme/ThemeProvider';
import { NetworkProvider } from '../src/providers/NetworkProvider';
import { AuthProvider } from '../src/providers/AuthProvider';
import { QueryProvider } from '../src/core/query/QueryProvider';
import CookieConsentBanner from '../src/components/legal/CookieConsentBanner';

SplashScreen.preventAutoHideAsync().catch(() => {});

/**
 * Inner component — has access to ThemeProvider so it can
 *   - paint the root background
 *   - drive the StatusBar style
 *   - hide the splash once the theme is resolved
 */
function RootNavigator() {
  const { colors: C, mode } = useAppTheme();
  const { authenticated, user } = useAuth();

  useEffect(() => {
    let cancelled = false;
    async function registerPush() {
      if (!authenticated || !user || !['ios', 'android'].includes(Platform.OS)) return;
      try {
        const existing = await Notifications.getPermissionsAsync();
        const permission = existing.status === 'granted' ? existing : await Notifications.requestPermissionsAsync();
        if (permission.status !== 'granted' || cancelled) return;
        const projectId = Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId;
        if (!projectId) return;
        const result = await Notifications.getExpoPushTokenAsync({ projectId });
        if (!cancelled) await typedApi.notifications.registerDevice(result.data, Platform.OS === 'ios' ? 'ios' : 'android');
      } catch (error) {
        if (__DEV__) console.warn('Push registration deferred:', error?.message || 'registration failed');
      }
    }
    registerPush();
    return () => { cancelled = true; };
  }, [authenticated, user?.id]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Small defer so the first frame has painted
    const t = setTimeout(() => setReady(true), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!ready) return;
    SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />

      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          // ✅ Paint each screen with the theme bg — no transparency
          contentStyle: { backgroundColor: C.bg },
          // Optional: fade feels calmer for auth flows
          animationDuration: 220,
        }}
      >
        {/* Named groups make intent clear at the layout level */}
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="(tabs-client)" />
        <Stack.Screen name="(tabs-pro)" />
      </Stack>
      <CookieConsentBanner />
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <QueryProvider>
            <NetworkProvider>
              <AuthProvider>
                <RootNavigator />
              </AuthProvider>
            </NetworkProvider>
          </QueryProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}