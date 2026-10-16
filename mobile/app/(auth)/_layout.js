// app/(auth)/_layout.js
import React from 'react';
import { Stack } from 'expo-router';
import { useAppTheme } from '../../src/theme/ThemeProvider';

export default function AuthLayout() {
  const { colors: C } = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        animationDuration: 220,
        contentStyle: { backgroundColor: C.bg },
      }}
    />
  );
}