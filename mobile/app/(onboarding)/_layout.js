import React, { useEffect, useMemo } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAuth } from '../../src/providers/AuthProvider';

export default function OnboardingLayout() {
  const { colors: C } = useAppTheme();
  const router = useRouter();
  const segments = useSegments();
  const { user, profile, loading } = useAuth();

  const stage = useMemo(() => {
    if (!user) return 'anonymous';
    if (!user.roleChosenAt) return 'needs-role';

    const vs = String(profile?.verification_status ?? 'unverified').toLowerCase();
    if (vs === 'verified') return 'done';
    return 'needs-verification';
  }, [user, profile]);

  useEffect(() => {
    if (loading) return;

    const current = segments[segments.length - 1]; // last segment name

    if (stage === 'anonymous') {
      router.replace('/(auth)/login'); // adjust to your actual login route
      return;
    }

    if (stage === 'needs-role') {
      if (current !== 'role') router.replace('/(onboarding)/role');
      return;
    }

    if (stage === 'needs-verification') {
      const allowed = new Set(['verification-gate', 'welcome', 'id-upload', 'phone-otp', 'selfie-liveness', 'pro-skills', 'review']);
      if (!allowed.has(current)) router.replace('/(onboarding)/verification-gate');
      return;
    }

    const dest = user.role === 'pro' ? '/(tabs-pro)' : '/(tabs-client)';
    router.replace(dest);
  }, [loading, stage, segments, router, user?.role]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: C.bg }]}>
        <ActivityIndicator color={C.primary} />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        animationDuration: 260,
        contentStyle: { backgroundColor: C.bg },
        gestureEnabled: true,
        statusBarStyle: 'light',
      }}
    >
      <Stack.Screen name="role" />
      <Stack.Screen name="verification-gate" />
      {/* `verify` has its own _layout.js — declaring a nested screen name here
          produced the "No route named verify/id-upload exists" warning. */}
      <Stack.Screen name="verify" />
      <Stack.Screen name="welcome" />
    </Stack>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});