import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from '../../src/theme/theme';
import { typedApi } from '../../src/core/api/client';

export default function AdminLedger() {
  const theme = useTheme();
  const [jobIdInput, setJobIdInput] = useState('');
  const [jobId, setJobId] = useState('');
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ['admin', 'ledger', jobId, page],
    queryFn: () => typedApi.admin.ledger({ page, pageSize: 100, jobId: jobId || undefined }),
  });
  const data = query.data;
  const card = { borderWidth: 1 as const, borderColor: theme.border, borderRadius: 12, backgroundColor: theme.surface, padding: 13 };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={{ color: theme.text, fontSize: 21, fontWeight: '800' }}>Financial ledger</Text>
      <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 18 }}>
        Append-only payment journal and debit/credit totals. A balanced ledger does not itself prove that a provider payout settled.
      </Text>
      <View style={card}>
        <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 8 }}>Filter by job ID (optional)</Text>
        <TextInput value={jobIdInput} onChangeText={setJobIdInput} autoCapitalize="none" autoCorrect={false} placeholder="Job UUID" placeholderTextColor={theme.muted} style={{ color: theme.text, borderWidth: 1, borderColor: theme.border, borderRadius: 9, padding: 10 }} />
        <Pressable onPress={() => { setJobId(jobIdInput.trim()); setPage(0); }} style={{ backgroundColor: theme.primary, borderRadius: 9, padding: 11, alignItems: 'center', marginTop: 9 }}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>APPLY FILTER</Text>
        </Pressable>
      </View>

      {query.isLoading ? <ActivityIndicator color={theme.primary} /> : null}
      {query.error ? <Text style={{ color: '#d9534f' }}>Could not load ledger. Refresh and try again.</Text> : null}

      {Object.entries(data?.reconciliation ?? {}).map(([currency, totals]) => (
        <View key={currency} style={card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: theme.text, fontWeight: '800' }}>{currency} reconciliation</Text>
            <Text style={{ color: totals.balanced ? '#16845b' : '#d9534f', fontSize: 11, fontWeight: '900' }}>{totals.balanced ? 'BALANCED' : 'MISMATCH'}</Text>
          </View>
          <Text style={{ color: theme.muted, marginTop: 8 }}>Debits: {(totals.debits / 100).toFixed(2)} {currency}</Text>
          <Text style={{ color: theme.muted, marginTop: 3 }}>Credits: {(totals.credits / 100).toFixed(2)} {currency}</Text>
        </View>
      ))}

      <Text style={{ color: theme.text, fontWeight: '800', marginTop: 5 }}>Entries ({data?.total ?? 0})</Text>
      {(data?.items ?? []).map((entry) => (
        <View key={entry.id} style={card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ color: theme.text, fontWeight: '800', flex: 1 }}>{entry.type.replaceAll('_', ' ')}</Text>
            <Text style={{ color: entry.direction === 'CREDIT' ? '#16845b' : theme.text, fontWeight: '900' }}>
              {entry.direction} {(entry.amountCents / 100).toFixed(2)} {entry.currency}
            </Text>
          </View>
          <Text style={{ color: theme.muted, fontSize: 11, marginTop: 6 }}>{entry.accountCode} · {new Date(entry.createdAt).toLocaleString()}</Text>
          <Text selectable style={{ color: theme.muted, fontSize: 10, marginTop: 5 }}>Job: {entry.jobId}</Text>
          {entry.providerReference ? <Text selectable style={{ color: theme.muted, fontSize: 10, marginTop: 3 }}>Provider ref: {entry.providerReference}</Text> : null}
        </View>
      ))}
      {!query.isLoading && !query.error && !(data?.items.length) ? <Text style={{ color: theme.muted }}>No ledger entries found for this filter.</Text> : null}
      <Pressable onPress={() => query.refetch()} style={{ borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 12, alignItems: 'center' }}>
        <Text style={{ color: theme.text, fontWeight: '800' }}>REFRESH LEDGER</Text>
      </Pressable>
    </ScrollView>
  );
}
