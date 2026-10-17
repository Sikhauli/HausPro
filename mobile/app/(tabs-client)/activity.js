import React, { useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, FlatList, RefreshControl,
  ActivityIndicator, Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAsync } from '../../src/hooks/useAsync';
import { API } from '../../src/lib/api';
import { withAlpha } from '../../src/lib/color';

const KIND_META = {
  payment:      { icon: 'cash-outline',              tone: 'success', label: 'Payment' },
  quote:        { icon: 'pricetag-outline',          tone: 'info',    label: 'Quote' },
  verification: { icon: 'shield-checkmark-outline',  tone: 'primary', label: 'Verification' },
  dispute:      { icon: 'warning-outline',           tone: 'danger',  label: 'Dispute' },
  job:          { icon: 'briefcase-outline',         tone: 'info',    label: 'Job' },
  message:      { icon: 'chatbubble-outline',        tone: 'info',    label: 'Message' },
  default:      { icon: 'ellipse-outline',           tone: 'muted',   label: 'Event' },
};

export default function Activity() {

  const { colors: C, isDark, radius } = useAppTheme();
  const insets = useSafeAreaInsets();

  const fetchActivity = useCallback(
    () => API.activity?.list?.().then((x) => Array.isArray(x?.data) ? x.data : []) ?? Promise.resolve([]),
    [],
  );
  const { data, loading, refreshing, error, refresh, reload } =
    useAsync(fetchActivity, []);

  const grouped = useMemo(() => groupByDay(data || []), [data]);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Activity" subtitle="Auditable timeline" />

      {loading && !refreshing ? (
        <Center C={C}>
          <ActivityIndicator color={C.primary} />
          <Text style={[styles.centerText, { color: C.muted }]}>
            Loading activity…
          </Text>
        </Center>
      ) : error ? (
        <Center C={C}>
          <Ionicons name="cloud-offline-outline" size={28} color={C.muted} />
          <Text style={[styles.centerText, { color: C.muted }]}>{error}</Text>
          <RetryButton C={C} onPress={reload} />
        </Center>
      ) : grouped.length === 0 ? (
        <Center C={C}>
          <View style={[styles.emptyIcon, { backgroundColor: C.surfaceAlt, borderRadius: radius.lg }]}>
            <Ionicons name="pulse-outline" size={28} color={C.muted} />
          </View>
          <Text style={[styles.emptyTitle, { color: C.text }]}>
            No recent activity
          </Text>
          <Text style={[styles.emptySub, { color: C.muted }]}>
            Payment, quote, verification, and dispute events will appear here.
          </Text>
        </Center>
      ) : (
        <FlatList
          data={grouped}
          keyExtractor={(g) => g.key}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insets.bottom + 40 },
          ]}
          showsVerticalScrollIndicator={false}
          initialNumToRender={6}
          maxToRenderPerBatch={6}
          updateCellsBatchingPeriod={50}
          windowSize={7}
          renderItem={({ item: group }) => (
            <View style={styles.group}>
              <Text style={[styles.groupLabel, { color: C.muted }]}>
                {group.label.toUpperCase()}
              </Text>

              <View style={[
                styles.card,
                {
                  backgroundColor: C.surface,
                  borderColor: C.border,
                  borderRadius: radius.xl,
                },
              ]}>
                {group.items.map((ev, idx) => (
                  <View key={ev.id}>
                    <ActivityRow item={ev} C={C} isDark={isDark} radius={radius} />
                    {idx < group.items.length - 1 && (
                      <View style={[styles.divider, { backgroundColor: C.border }]} />
                    )}
                  </View>
                ))}
              </View>
            </View>
          )}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={C.muted}
              colors={[C.primary]}
            />
          }
        />
      )}
    </View>
  );
}

/* ── Row ── */
function ActivityRow({ item, C, isDark, radius }) {
  const meta = KIND_META[item.kind] || KIND_META.default;
  const toneColor = {
    success: C.success, warning: C.warning, danger: C.danger,
    info: C.info, primary: C.primary, muted: C.muted,
  }[meta.tone];

  return (
    <View style={styles.row}>
      <View
        style={[
          styles.rowIcon,
          {
            backgroundColor: withAlpha(toneColor, isDark ? 0.18 : 0.10),
            borderRadius: radius.md,
          },
        ]}
      >
        <Ionicons name={meta.icon} size={15} color={toneColor} />
      </View>

      <View style={{ flex: 1, gap: 3 }}>
        <View style={styles.rowHead}>
          <Text style={[styles.rowLabel, { color: C.muted }]}>
            {meta.label.toUpperCase()}
          </Text>
          <Text style={[styles.rowTime, { color: C.faint }]}>
            {formatTime(item.created_at)}
          </Text>
        </View>
        <Text style={[styles.rowTitle, { color: C.text }]} numberOfLines={2}>
          {item.title || item.description || 'Event'}
        </Text>
        {!!item.amount && (
          <Text style={[styles.rowAmount, { color: toneColor }]}>
            {item.amount}
          </Text>
        )}
      </View>
    </View>
  );
}

function Center({ children }) {
  return <View style={styles.center}>{children}</View>;
}

function RetryButton({ C, onPress }) {
  const { radius } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.retryBtn,
        {
          borderColor: C.border,
          borderRadius: radius.md,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <Text style={[styles.retryText, { color: C.primary }]}>Try again</Text>
    </Pressable>
  );
}

/* ── Helpers ── */
function groupByDay(items) {
  const buckets = new Map();
  items.forEach((it) => {
    const key = dayKey(it.created_at);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(it);
  });
  return Array.from(buckets.entries())
    .map(([key, list]) => ({
      key,
      label: dayLabel(key),
      items: list.sort(
        (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0),
      ),
    }))
    .sort((a, b) => (a.key < b.key ? 1 : -1));
}

function dayKey(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return 'unknown';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayLabel(key) {
  const today = dayKey();
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterday = dayKey(y);
  if (key === today) return 'Today';
  if (key === yesterday) return 'Yesterday';
  const d = new Date(key);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

/* ── Styles ── */
const styles = StyleSheet.create({
  root: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingTop: 12 },

  group: { gap: 10, marginBottom: 20 },
  groupLabel: {
    fontSize: 10, fontWeight: '800', letterSpacing: 1.4, marginLeft: 4,
  },

  card: {
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
    overflow: 'hidden',
  },

  row: { flexDirection: 'row', gap: 12, padding: 14 },
  rowIcon: {
    width: 32, height: 32,
    alignItems: 'center', justifyContent: 'center',
  },
  rowHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowLabel: { fontSize: 9.5, fontWeight: '800', letterSpacing: 1.2 },
  rowTime:  { fontSize: 10, fontWeight: '600' },
  rowTitle: { fontSize: 13, fontWeight: '700', lineHeight: 17 },
  rowAmount: { fontSize: 12, fontWeight: '800', marginTop: 2 },

  divider: { height: StyleSheet.hairlineWidth, marginLeft: 58 },

  center: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    gap: 10, padding: 40,
  },
  centerText: { fontSize: 12.5, fontWeight: '600', textAlign: 'center' },

  emptyIcon: {
    width: 60, height: 60,
    alignItems: 'center', justifyContent: 'center', marginBottom: 4,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  emptySub: {
    fontSize: 12, textAlign: 'center',
    maxWidth: 260, lineHeight: 16,
  },

  retryBtn: {
    paddingHorizontal: 16, paddingVertical: 9,
    borderWidth: StyleSheet.hairlineWidth, marginTop: 4,
  },
  retryText: { fontSize: 12.5, fontWeight: '700' },
});