// import React from 'react';import {useRouter} from 'expo-router';import {Screen,Card,Button,TextLabel} from '../../src/components/ui';import AppHeader from '../../src/components/AppHeader';export default function Earnings(){const r=useRouter();return <Screen scroll><AppHeader title="Earnings" subtitle="PAYOUTS"/><Card><TextLabel size="xxl" weight="900">R 0.00</TextLabel><TextLabel muted>Available after completed escrow lifecycle.</TextLabel></Card><Button variant="outline" onPress={()=>r.push('/(tabs-pro)/bank-account')}>MANAGE BANK ACCOUNT</Button></Screen>}



import React, { useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, TextLabel } from '../../src/components/ui';
import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAsync } from '../../src/hooks/useAsync';
import { useRefreshOnFocus } from '../../src/hooks/useRefreshOnFocus';
import { API } from '../../src/lib/api';
import { formatMoney } from '../../src/lib/format';

const TX_TONE = {
  payout: { icon: 'arrow-up-circle', color: 'danger', label: 'Payout' },
  earning: { icon: 'arrow-down-circle', color: 'success', label: 'Earning' },
  escrow: { icon: 'lock-closed', color: 'info', label: 'Escrow' },
  refund: { icon: 'return-down-back', color: 'warning', label: 'Refund' },
  fee: { icon: 'receipt', color: 'muted', label: 'Fee' },
};

export default function Earnings() {
  const r = useRouter();
  const { colors: C, isDark } = useAppTheme();

  const fetchEarnings = useCallback(
    () =>
      API.earnings?.summary?.().then((x) => x.data || { available: 0, pending: 0, transactions: [] }) ??
      Promise.resolve({ available: 0, pending: 0, transactions: [] }),
    []
  );
  const { data, loading, refreshing, error, refresh, reload } = useAsync(fetchEarnings, []);
  useRefreshOnFocus(refresh);

  const available = data?.available ?? 0;
  const pending = data?.pending ?? 0;
  const lifetime = data?.lifetime ?? 0;
  const transactions = useMemo(() => data?.transactions || [], [data]);

  const toneColor = (tone) =>
    ({ success: C.success, danger: C.danger, warning: C.warning, info: C.info, muted: C.muted }[tone] || C.muted);

  const renderTx = useCallback(
    ({ item }) => {
      const meta = TX_TONE[item.kind] || TX_TONE.earning;
      const color = toneColor(meta.color);
      const sign = item.kind === 'payout' ? '-' : '+';
      const amount = `${sign}${formatMoney(Math.abs(item.amount || 0))}`;
      return (
        <View style={styles.txRow}>
          <View style={[styles.txIcon, { backgroundColor: withAlpha(color, isDark ? 0.2 : 0.1) }]}>
            <Ionicons name={meta.icon} size={16} color={color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.txTitle, { color: C.text }]} numberOfLines={1}>
              {item.title || meta.label}
            </Text>
            <Text style={[styles.txSub, { color: C.muted }]} numberOfLines={1}>
              {formatDate(item.created_at)} · {meta.label}
            </Text>
          </View>
          <Text style={[styles.txAmount, { color }]}>{amount}</Text>
        </View>
      );
    },
    [C, isDark]
  );

  return (
    <Screen>
      <AppHeader title="Earnings" subtitle="PAYOUTS" />

      {loading && !refreshing ? (
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
          <Text style={[styles.centerText, { color: C.muted }]}>Loading earnings…</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={28} color={C.muted} />
          <Text style={[styles.centerText, { color: C.muted }]}>{error}</Text>
          <Pressable
            onPress={reload}
            style={({ pressed }) => [
              styles.retryBtn,
              { borderColor: C.border, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[styles.retryText, { color: C.primary }]}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={transactions}
          keyExtractor={(x) => String(x.id)}
          renderItem={renderTx}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.primary} />
          }
          ListHeaderComponent={
            <>
              {/* Available balance */}
              <View
                style={[
                  styles.balanceCard,
                  {
                    backgroundColor: C.primary,
                    shadowColor: '#000',
                  },
                ]}
              >
                <Text style={styles.balanceEyebrow}>AVAILABLE TO PAYOUT</Text>
                <Text style={styles.balanceValue}>{formatMoney(available)}</Text>

                <View style={styles.balanceMeta}>
                  <View style={styles.balanceMetaItem}>
                    <Text style={styles.balanceMetaLabel}>Pending</Text>
                    <Text style={styles.balanceMetaValue}>{formatMoney(pending)}</Text>
                  </View>
                  <View style={[styles.balanceDivider, { backgroundColor: 'rgba(255,255,255,0.25)' }]} />
                  <View style={styles.balanceMetaItem}>
                    <Text style={styles.balanceMetaLabel}>Lifetime</Text>
                    <Text style={styles.balanceMetaValue}>{formatMoney(lifetime)}</Text>
                  </View>
                </View>
              </View>

              {/* Manage bank */}
              <Pressable
                onPress={() => r.push('/(tabs-pro)/bank-account')}
                style={({ pressed }) => [
                  styles.bankRow,
                  {
                    backgroundColor: C.surface,
                    borderColor: C.border,
                    opacity: pressed ? 0.9 : 1,
                  },
                ]}
                accessibilityRole="button"
              >
                <View style={[styles.bankIcon, { backgroundColor: C.surfaceAlt }]}>
                  <Ionicons name="card-outline" size={18} color={C.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.bankTitle, { color: C.text }]}>Bank account</Text>
                  <Text style={[styles.bankSub, { color: C.muted }]}>
                    Payout timing depends on provider settlement and bank processing
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={C.muted} />
              </Pressable>

              {/* Transactions header */}
              {transactions.length > 0 && (
                <Text style={[styles.sectionLabel, { color: C.muted }]}>TRANSACTIONS</Text>
              )}
            </>
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={[styles.emptyIcon, { backgroundColor: C.surfaceAlt }]}>
                <Ionicons name="wallet-outline" size={28} color={C.muted} />
              </View>
              <Text style={[styles.emptyTitle, { color: C.text }]}>No earnings yet</Text>
              <Text style={[styles.emptySub, { color: C.muted }]}>
                Available funds appear after a completed escrow lifecycle releases payment.
              </Text>
            </View>
          }
        />
      )}
    </Screen>
  );
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function withAlpha(hex, alpha) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
}

const styles = StyleSheet.create({
  listContent: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 },

  balanceCard: {
    borderRadius: 22,
    padding: 22,
    shadowOpacity: 0.15,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
    marginBottom: 14,
  },
  balanceEyebrow: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  balanceValue: {
    color: '#fff',
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -1,
    marginTop: 8,
  },
  balanceMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.25)',
  },
  balanceMetaItem: { flex: 1 },
  balanceMetaLabel: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  balanceMetaValue: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
    marginTop: 3,
  },
  balanceDivider: { width: 1, height: 32, marginHorizontal: 16 },

  bankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 18,
  },
  bankIcon: {
    width: 38, height: 38, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center',
  },
  bankTitle: { fontSize: 14, fontWeight: '800' },
  bankSub: { fontSize: 11.5, marginTop: 2, lineHeight: 15 },

  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 8,
    marginLeft: 4,
  },

  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  txIcon: {
    width: 34, height: 34, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  txTitle: { fontSize: 13.5, fontWeight: '700' },
  txSub: { fontSize: 11.5, marginTop: 2, fontWeight: '600' },
  txAmount: { fontSize: 14, fontWeight: '900' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 40 },
  centerText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  retryBtn: {
    paddingHorizontal: 16, paddingVertical: 9, borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth, marginTop: 4,
  },
  retryText: { fontSize: 13, fontWeight: '700' },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 40 },
  emptyIcon: {
    width: 64, height: 64, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center', marginBottom: 4,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800' },
  emptySub: { fontSize: 12.5, textAlign: 'center', maxWidth: 280, lineHeight: 17 },
});