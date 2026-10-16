import React from 'react';
import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../src/providers/AuthProvider';

export default function Index() {
  const { session, loading, user } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!session) return <Redirect href="/(auth)/login" />;
  if (!user?.roleChosenAt) return <Redirect href="/(onboarding)/role" />;
  const role = String(user?.role || '').toLowerCase();
  return <Redirect href={role === 'pro' ? '/(tabs-pro)' : '/(tabs-client)'} />;
}