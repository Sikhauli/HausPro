import React, { useEffect, useState } from 'react';
import { View, Platform, AppState } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { useAuth } from '../src/providers/AuthProvider';
import { typedApi } from '../src/core/api/client';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ThemeProvider, useAppTheme } from '../src/theme/ThemeProvider';
import { NetworkProvider } from '../src/providers/NetworkProvider';
import { AuthProvider } from '../src/providers/AuthProvider';
import { QueryProvider } from '../src/core/query/QueryProvider';
import { useNetwork } from '../src/providers/NetworkProvider';
import { syncPendingQueue } from '../src/lib/queueSync';

SplashScreen.preventAutoHideAsync().catch(() => {});

/**
 * Inner component — paints the root background, drives the status bar,
 * and hides the splash once the first frame can render.
 */
function RootNavigator() {
  const { colors: C, mode } = useAppTheme();
  const { authenticated, user } = useAuth();
  const { online } = useNetwork();

  useEffect(() => {
    if (!authenticated || !user?.id || !online) return undefined;
    let cancelled = false;
    const sync = () => {
      if (cancelled) return;
      void syncPendingQueue(user.id, { shouldContinue: () => !cancelled }).catch((error) => {
        if (__DEV__) console.warn('Queued action sync deferred:', error?.message || 'sync failed');
      });
    };
    sync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [authenticated, user?.id, online]);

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
    void registerPush();
    return () => { cancelled = true; };
  }, [authenticated, user?.id]);

  const [ready, setReady] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setReady(true), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          // Native directional transitions feel more continuous than fading
          // every screen, especially when drilling into a job or transaction.
          animation: 'default',
          contentStyle: { backgroundColor: C.bg },
          animationDuration: 200,
        }}
      >
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="(tabs-client)" />
        <Stack.Screen name="(tabs-pro)" />
      </Stack>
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
