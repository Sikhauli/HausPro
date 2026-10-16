// app/(onboarding)/verify/_layout.js
import React from 'react';
import { Stack } from 'expo-router';
import { useAppTheme } from '../../../src/theme/ThemeProvider';

export default function VerifyLayout() {
  const { colors: C } = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: C.bg },
      }}
    />
  );
}