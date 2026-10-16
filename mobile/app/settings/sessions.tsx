import React from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { typedApi } from '../../src/core/api/client';

export default function ActiveSessions() {
  const { colors: C, radius } = useAppTheme();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['auth', 'sessions'], queryFn: typedApi.auth.sessions });
  const revoke = useMutation({
    mutationFn: typedApi.auth.revokeSession,
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['auth', 'sessions'] }); },
    onError: (error: any) => Alert.alert('Could not revoke session', error?.message || 'Please try again.'),
  });
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <AppHeader title="Active sessions" subtitle="ACCOUNT SECURITY" showBack />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
        <Text style={{ color: C.muted, fontSize: 12, lineHeight: 18, marginBottom: 4 }}>
          Revoking a session invalidates its refresh-token family. The device may need to sign in again when its access token expires.
        </Text>
        {query.isLoading ? <ActivityIndicator color={C.primary} /> : null}
        {query.error ? <Text style={{ color: C.danger }}>Unable to load sessions. Pull to refresh by reopening this screen.</Text> : null}
        {(query.data ?? []).map((session) => (
          <View key={session.id} style={{ padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: C.border, backgroundColor: C.surface, gap: 7 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
              <Ionicons name="phone-portrait-outline" size={21} color={C.primary} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontWeight: '900' }}>{session.devicePlatform || 'Unknown device'}</Text>
                <Text style={{ color: C.muted, fontSize: 11, marginTop: 3 }}>{session.userAgent || 'Device details unavailable'}</Text>
              </View>
            </View>
            <Text style={{ color: C.muted, fontSize: 11 }}>Signed in: {new Date(session.createdAt).toLocaleString()}</Text>
            <Text style={{ color: C.muted, fontSize: 11 }}>Refresh session expires: {new Date(session.expiresAt).toLocaleString()}</Text>
            {session.createdByIp ? <Text style={{ color: C.muted, fontSize: 11 }}>IP: {session.createdByIp}</Text> : null}
            <Pressable disabled={revoke.isPending} onPress={() => Alert.alert('Revoke this session?', 'This will invalidate this device session family.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Revoke', style: 'destructive', onPress: () => revoke.mutate(session.id) }])} style={{ alignSelf: 'flex-start', borderWidth: 1, borderColor: C.danger, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 8, marginTop: 4, opacity: revoke.isPending ? 0.5 : 1 }}>
              <Text style={{ color: C.danger, fontWeight: '800', fontSize: 11 }}>REVOKE SESSION</Text>
            </Pressable>
          </View>
        ))}
        {!query.isLoading && !query.error && !(query.data?.length) ? <Text style={{ color: C.muted }}>No active refresh sessions were found.</Text> : null}
        <Pressable onPress={() => query.refetch()} style={{ padding: 12, borderRadius: 10, borderWidth: 1, borderColor: C.border, alignItems: 'center' }}><Text style={{ color: C.text, fontWeight: '800' }}>REFRESH</Text></Pressable>
      </ScrollView>
    </View>
  );
}
