import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/theme';
import { typedApi, type AdminAnalyticsResponse, type AdminAnalyticsTrend } from '../../src/core/api/client';

type Theme = ReturnType<typeof useTheme>;
type CountRow = { status?: string; role?: string; currency?: string; count: number; amountCents?: number };

function money(cents: number, currency = 'ZAR') {
  return new Intl.NumberFormat('en-ZA', { style: 'currency', currency, maximumFractionDigits: 0 }).format((cents || 0) / 100);
}
function Metric({ label, value, theme }: { label: string; value: string | number; theme: Theme }) {
  return <View style={{ width: '48%', padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, marginBottom: 10 }}>
    <Text style={{ color: theme.muted, fontSize: 11 }}>{label}</Text>
    <Text numberOfLines={1} style={{ color: theme.text, fontSize: 20, fontWeight: '800', marginTop: 7 }}>{String(value)}</Text>
  </View>;
}
function Breakdown({ title, rows, theme, amount = false }: { title: string; rows: CountRow[]; theme: any; amount?: boolean }) {
  return <View style={{ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, marginTop: 12 }}>
    <Text style={{ color: theme.text, fontWeight: '800', marginBottom: 10 }}>{title}</Text>
    {!rows.length ? <Text style={{ color: theme.muted }}>No data for this period.</Text> : rows.map((row, index) =>
      <View key={String(row.status || row.role || row.currency || index)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: index ? 1 : 0, borderTopColor: theme.border }}>
        <Text style={{ color: theme.muted, flex: 1, fontSize: 12 }}>{(row.status || row.role || row.currency || 'Unknown').replace(/_/g, ' ')}</Text>
        <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>{row.count}</Text>
        {amount && <Text style={{ color: theme.text, marginLeft: 10, fontSize: 12 }}>{money(row.amountCents || 0, row.currency || 'ZAR')}</Text>}
      </View>
    )}
  </View>;
}

export default function AdminAnalyticsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [days, setDays] = useState(30);
  const query = useQuery({ queryKey: ['admin', 'analytics', days], queryFn: () => typedApi.admin.analytics(days), staleTime: 60_000, refetchOnWindowFocus: false });
  const data: AdminAnalyticsResponse | undefined = query.data;
  const summary = data?.summary;
  const trends: AdminAnalyticsTrend[] = data?.trends ?? [];
  const chart = useMemo(() => trends.slice(-14), [trends]);
  const maxUsers = Math.max(1, ...chart.map((item) => item.newUsers));
  const maxJobs = Math.max(1, ...chart.map((item) => item.newJobs));

  return <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
    <Pressable onPress={() => router.back()} style={{ alignSelf: 'flex-start', paddingVertical: 8, paddingRight: 12 }}>
      <Text style={{ color: theme.primary, fontWeight: '700' }}>‹  Back to admin</Text>
    </Pressable>
    <Text style={{ fontSize: 22, fontWeight: '800', color: theme.text }}>Platform analytics</Text>
    <Text style={{ color: theme.muted, marginTop: 4 }}>Aggregated marketplace, activity and payment performance.</Text>
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 16 }}>
      {[7, 30, 90].map((value) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: days === value }} onPress={() => setDays(value)} style={{ paddingHorizontal: 18, paddingVertical: 9, borderRadius: 20, backgroundColor: days === value ? theme.primary : theme.surface, borderWidth: 1, borderColor: days === value ? theme.primary : theme.border }}>
        <Text style={{ color: days === value ? '#FFFFFF' : theme.text, fontWeight: '700' }}>{value} days</Text>
      </Pressable>)}
    </View>
    {query.isLoading ? <Text style={{ color: theme.muted, paddingVertical: 20 }}>Loading analytics…</Text> : query.isError ?
      <View style={{ padding: 14, borderWidth: 1, borderColor: theme.border, borderRadius: 12 }}>
        <Text style={{ color: theme.text, fontWeight: '700' }}>Analytics could not be loaded.</Text>
        <Text style={{ color: theme.muted, marginTop: 6 }}>Check your admin session and connection, then try again.</Text>
        <Pressable onPress={() => query.refetch()} style={{ paddingVertical: 12 }}><Text style={{ color: theme.primary, fontWeight: '700' }}>Retry</Text></Pressable>
      </View> :
      <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <Metric label="Total users" value={summary?.totalUsers ?? 0} theme={theme} />
          <Metric label="Total jobs" value={summary?.totalJobs ?? 0} theme={theme} />
          <Metric label="Successful payments" value={summary?.paidPayments ?? 0} theme={theme} />
          <Metric label="Paid volume" value="By currency ↓" theme={theme} />
          <Metric label="Pending verifications" value={summary?.pendingVerifications ?? 0} theme={theme} />
          <Metric label="Open disputes" value={summary?.openDisputes ?? 0} theme={theme} />
        </View>
        <View style={{ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, marginTop: 2 }}>
          <Text style={{ color: theme.text, fontWeight: '800' }}>Daily activity</Text>
          <Text style={{ color: theme.muted, fontSize: 11, marginTop: 3 }}>Latest 14 days · bars scale independently by metric</Text>
          {chart.map((item) => <View key={item.date} style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 12 }}>
            <Text style={{ width: 48, color: theme.muted, fontSize: 10 }}>{item.date.slice(5)}</Text>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ height: 7, borderRadius: 4, width: `${Math.max(item.newUsers ? 2 : 0, item.newUsers / maxUsers * 100)}%`, backgroundColor: theme.primary }} />
              <View style={{ height: 7, borderRadius: 4, width: `${Math.max(item.newJobs ? 2 : 0, item.newJobs / maxJobs * 100)}%`, backgroundColor: theme.muted }} />
            </View>
            <Text style={{ width: 52, textAlign: 'right', color: theme.text, fontSize: 10 }}>{item.newUsers}u · {item.newJobs}j</Text>
          </View>)}
          <Text style={{ color: theme.muted, fontSize: 10, marginTop: 12 }}>Legend: primary = new users; grey = new jobs.</Text>
        </View>
        <Breakdown title="Users by role" rows={data?.usersByRole ?? []} theme={theme} />
        <Breakdown title="Jobs by status" rows={data?.jobsByStatus ?? []} theme={theme} />
        <Breakdown title="Payments by status" rows={data?.paymentsByStatus ?? []} theme={theme} />
        <Breakdown title="Escrows by status" rows={data?.escrowsByStatus ?? []} theme={theme} />
        <Breakdown title="Disputes by status" rows={data?.disputesByStatus ?? []} theme={theme} />
        <Breakdown title="Paid volume by currency" rows={data?.paidVolumeByCurrency ?? []} theme={theme} amount />
        <Text style={{ color: theme.muted, fontSize: 10, marginTop: 16 }}>Generated {data?.generatedAt ? new Date(data.generatedAt).toLocaleString() : '—'}. Financial figures are based on recorded paid payment intents and are not a substitute for provider settlement reconciliation.</Text>
        <Pressable onPress={() => query.refetch()} style={{ alignSelf: 'flex-start', paddingVertical: 14 }}><Text style={{ color: theme.primary, fontWeight: '700' }}>Refresh analytics</Text></Pressable>
      </>
    }
  </ScrollView>;
}
