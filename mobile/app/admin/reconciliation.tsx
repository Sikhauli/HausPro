import React from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from '../../src/theme/theme';
import { typedApi } from '../../src/core/api/client';

export default function AdminReconciliation() {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['admin', 'reconciliation'], queryFn: typedApi.admin.reconciliation, refetchInterval: 60_000 });
  const retry = useMutation({ mutationFn: typedApi.admin.retryFailedPayout, onSuccess: (result: any) => { queryClient.invalidateQueries({ queryKey: ['admin', 'reconciliation'] }); Alert.alert('Payout retry submitted', result?.message || 'Payout retry queued.'); }, onError: (error: any) => Alert.alert('Retry blocked', error?.message || 'Reconcile the provider status before retrying.') });
  const data: any = query.data || {};
  const sections = [
    { title: 'Payouts requiring review', items: data.payouts || [], empty: 'No unresolved payout exceptions.' },
    { title: 'Refunds requiring review', items: data.refunds || [], empty: 'No unresolved refund exceptions.' },
    { title: 'Stale payment intents', items: data.pendingPayments || [], empty: 'No payments waiting for reconciliation.' },
    { title: 'Unmatched provider events', items: data.unmatchedProviderEvents || [], empty: 'No unmatched provider events.' },
  ];
  return <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, gap: 14 }} refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => query.refetch()} />}>
    <Text style={{ color: theme.text, fontSize: 21, fontWeight: '900' }}>Provider reconciliation</Text>
    <Text style={{ color: theme.muted, lineHeight: 19 }}>Exceptions are not automatically resolved by changing a database status. Verify the provider record and ledger before taking action.</Text>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {[['Payouts', data.counts?.payoutsNeedingReview || 0], ['Refunds', data.counts?.refundsNeedingReview || 0], ['Stale payments', data.counts?.stalePayments || 0]].map(([label, value]) => <View key={String(label)} style={{ flex: 1, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, backgroundColor: theme.surface }}><Text style={{ color: theme.muted, fontSize: 11 }}>{label}</Text><Text style={{ color: theme.text, fontSize: 22, fontWeight: '900', marginTop: 5 }}>{String(value)}</Text></View>)}
    </View>
    <View style={{ borderWidth: 1, borderColor: (data.counts?.unbalancedJournals || 0) ? '#b91c1c' : theme.border, borderRadius: 12, padding: 12, backgroundColor: theme.surface }}>
      <Text style={{ color: (data.counts?.unbalancedJournals || 0) ? '#b91c1c' : theme.text, fontWeight: '800' }}>{data.counts?.unbalancedJournals || 0} unbalanced financial journal(s)</Text>
      <Text style={{ color: theme.muted, fontSize: 12, marginTop: 4 }}>Checked by individual payment, payout, refund or reversal event.</Text>
    </View>
    <View style={{ borderWidth: 1, borderColor: theme.border, borderRadius: 12, backgroundColor: theme.surface, padding: 14 }}>
      <Text style={{ color: theme.text, fontWeight: '800' }}>Ledger balance by currency</Text>
      {Object.entries(data.ledgerReconciliation || {}).map(([currency, value]: any) => <Text key={currency} style={{ color: value.balanced ? '#15803d' : '#b91c1c', marginTop: 7 }}>{currency}: debits {value.debits} · credits {value.credits} · {value.balanced ? 'balanced' : 'MISMATCH'}</Text>)}
      {!Object.keys(data.ledgerReconciliation || {}).length && <Text style={{ color: theme.muted, marginTop: 7 }}>No ledger entries yet.</Text>}
    </View>
    <View style={{ borderWidth: 1, borderColor: theme.border, borderRadius: 12, backgroundColor: theme.surface, padding: 14, gap: 8 }}>
      <Text style={{ color: theme.text, fontWeight: '800' }}>Journal-level integrity</Text>
      <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 17 }}>A globally balanced ledger can still contain an individually unbalanced payment. These entries are grouped by financial event and currency.</Text>
      {(data.unbalancedJournals || []).length ? data.unbalancedJournals.map((journal: any) => <View key={`${journal.journalId}:${journal.currency}`} style={{ borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 8, gap: 3 }}><Text style={{ color: '#b91c1c', fontWeight: '800' }}>{journal.currency} · difference {(Number(journal.differenceCents || 0) / 100).toFixed(2)}</Text><Text style={{ color: theme.muted, fontSize: 11 }}>Journal: {journal.journalId}</Text><Text style={{ color: theme.muted, fontSize: 11 }}>Debits: {journal.debits} · Credits: {journal.credits}</Text></View>) : <Text style={{ color: '#15803d', fontSize: 12 }}>No unbalanced journals found in the reconciliation result.</Text>}
    </View>
    {sections.map((section) => <View key={section.title} style={{ gap: 8 }}><Text style={{ color: theme.text, fontWeight: '900', fontSize: 16 }}>{section.title}</Text>{section.items.length ? section.items.map((item: any) => <View key={item.id} style={{ borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 13, backgroundColor: theme.surface, gap: 5 }}><Text style={{ color: theme.text, fontWeight: '800' }}>{item.status.replace(/_/g, ' ')}{Number.isFinite(item.amountCents) ? ` · ${(item.amountCents / 100).toFixed(2)} ${item.currency}` : ''}</Text><Text style={{ color: theme.muted, fontSize: 11 }}>{item.jobId ? `Job ${item.jobId} · ` : ''}{item.eventType ? `Event ${item.eventType} · ` : ''}{item.id}</Text>{item.providerReference ? <Text style={{ color: theme.muted, fontSize: 11 }}>Provider ref: {item.providerReference}</Text> : null}{item.eventId ? <Text style={{ color: theme.muted, fontSize: 11 }}>Event ID: {item.eventId}</Text> : null}{item.failureReason ? <Text style={{ color: '#b91c1c', fontSize: 12 }}>{item.failureReason}</Text> : null}{section.title === 'Payouts requiring review' && ['FAILED', 'BLOCKED_CONFIG'].includes(item.status) ? <Pressable disabled={retry.isPending} onPress={() => Alert.alert('Retry failed payout?', 'This is allowed only for provider-confirmed failures or configuration-blocked transfers. The retry uses a new nonce.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Retry payout', onPress: () => retry.mutate(item.id) }])} style={{ marginTop: 8, backgroundColor: theme.primary, padding: 10, borderRadius: 8, alignItems: 'center', opacity: retry.isPending ? 0.5 : 1 }}><Text style={{ color: '#fff', fontWeight: '800' }}>Retry after fixing payout configuration</Text></Pressable> : null}</View>) : <Text style={{ color: theme.muted }}>{section.empty}</Text>}</View>)}
  </ScrollView>;
}
