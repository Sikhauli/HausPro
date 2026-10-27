import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAuth } from '../../src/providers/AuthProvider';
import { typedApi } from '../../src/core/api/client';

type Item = { id: string; jobId: string; amountCents: number; currency: string; status: string; createdAt: string; settledAt?: string | null; failureReason?: string | null; job?: { title: string; status: string } | null; escrow?: { status: string } | null };
const money = (amount: number, currency: string) => new Intl.NumberFormat('en-ZA', { style: 'currency', currency: currency || 'ZAR' }).format(amount / 100);

export default function TransactionsScreen() {
  const { colors: C, radius } = useAppTheme();
  const { user } = useAuth();
  const role = String(user?.role || '').toLowerCase();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const result = role === 'pro' ? await typedApi.payments.payouts() : role === 'client' ? await typedApi.payments.history() : [];
      const refunds = role === 'client' ? await typedApi.payments.refunds() : [];
      setItems([...(result as Item[]), ...(refunds as Item[])].sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
    } catch (e: any) { setError(e?.message || 'Could not load transaction history.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, [role]);
  useEffect(() => { load(); }, [load]);
  return <View style={{ flex: 1, backgroundColor: C.bg }}>
    <AppHeader title="Transaction history" subtitle="PAYMENTS & SETTLEMENTS" showBack />
    {loading ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={C.primary} /></View> :
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={C.primary} />}>
        {!!error && <Text style={{ color: C.danger || '#dc2626' }}>{error}</Text>}
        {!items.length && !error && <View style={{ padding: 20, borderRadius: radius.lg, backgroundColor: C.surface, borderColor: C.border, borderWidth: 1 }}><Text style={{ color: C.text, fontWeight: '800' }}>No transactions yet</Text><Text style={{ color: C.muted, marginTop: 6, lineHeight: 20 }}>Payments, payouts and refunds will appear here as they are created and verified.</Text></View>}
        {items.map((item) => <View key={item.id} style={{ padding: 15, borderRadius: radius.lg, backgroundColor: C.surface, borderColor: C.border, borderWidth: 1, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}><Text numberOfLines={1} style={{ flex: 1, color: C.text, fontWeight: '800' }}>{item.job?.title || (role === 'pro' ? 'Professional payout' : 'Transaction')}</Text><Text style={{ color: C.text, fontWeight: '900' }}>{money(item.amountCents, item.currency)}</Text></View>
          <Text style={{ color: C.primary, fontSize: 12, fontWeight: '800' }}>{item.status.replace(/_/g, ' ')}</Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>Job: {item.jobId} · {new Date(item.createdAt).toLocaleString()}</Text>
          {item.settledAt ? <Text style={{ color: C.muted, fontSize: 12 }}>Settled: {new Date(item.settledAt).toLocaleString()}</Text> : null}
          {item.failureReason ? <Text style={{ color: C.muted, fontSize: 12 }}>{item.failureReason}</Text> : null}
          {item.escrow?.status ? <Text style={{ color: C.muted, fontSize: 12 }}>Escrow: {item.escrow.status.replace(/_/g, ' ')}</Text> : null}
        </View>)}
      </ScrollView>}
  </View>;
}
