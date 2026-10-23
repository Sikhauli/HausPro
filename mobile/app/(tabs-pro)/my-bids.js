import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAsync } from '../../src/hooks/useAsync';
import { useRefreshOnFocus } from '../../src/hooks/useRefreshOnFocus';
import { API } from '../../src/lib/api';
import { formatMoney } from '../../src/lib/format';
import { withAlpha } from '../../src/lib/color';
import { resolveQuoteStatus, resolveJobStatus } from '../../src/lib/jobState';

/* ────────────────────────────────────────────────────────────
   Buckets — one per meaningful stage in a pro's pipeline.
   Derived from BOTH quote status and job status.
   ──────────────────────────────────────────────────────────── */
const FILTERS = [
  { key: 'all',         label: 'All' },
  { key: 'submitted',   label: 'Pending' },
  { key: 'won',         label: 'Won' },
  { key: 'in_progress', label: 'Active' },
  { key: 'action',      label: 'Needs you' },
  { key: 'completed',   label: 'Done' },
  { key: 'lost',        label: 'Lost' },
];

/* Decide which bucket a bid belongs in. */
function bucketFor(bid) {
  const quote = resolveQuoteStatus(bid.status).key;
  const job = resolveJobStatus(bid.job?.status).key;

  if (quote === 'rejected')  return 'lost';
  if (quote === 'withdrawn') return 'lost';
  if (quote === 'submitted') return 'submitted';

  switch (job) {
    case 'accepted':              return 'won';
    case 'in_progress':           return 'in_progress';
    case 'awaiting_confirmation': return 'action';
    case 'disputed':              return 'action';
    case 'completed':             return 'completed';
    case 'cancelled':             return 'lost';
    default:                      return 'won';
  }
}

/* Visual status pill for a bid — combines quote + job lifecycle. */
function displayStatusFor(bid) {
  const quote = resolveQuoteStatus(bid.status);
  const job = resolveJobStatus(bid.job?.status);

  if (quote.key === 'rejected')  return { label: 'Lost',              tone: 'danger' };
  if (quote.key === 'withdrawn') return { label: 'Withdrawn',         tone: 'muted' };
  if (quote.key === 'submitted') return { label: 'Pending',           tone: 'warning' };

  switch (job.key) {
    case 'accepted':              return { label: 'Won',               tone: 'success' };
    case 'in_progress':           return { label: 'In progress',       tone: 'info' };
    case 'awaiting_confirmation': return { label: 'Awaiting approval', tone: 'warning' };
    case 'completed':             return { label: 'Completed',         tone: 'success' };
    case 'disputed':              return { label: 'Disputed',          tone: 'danger' };
    case 'cancelled':             return { label: 'Cancelled',         tone: 'muted' };
    default:                      return { label: 'Won',               tone: 'success' };
  }
}

/* Inline hint line rendered at the bottom of the card. */
function hintFor(bid) {
  const quote = resolveQuoteStatus(bid.status).key;
  const job = resolveJobStatus(bid.job?.status).key;

  if (quote === 'submitted') return 'Waiting for the client to respond.';
  if (quote === 'rejected')  return 'The client chose another professional.';
  if (quote === 'withdrawn') return 'You withdrew this quote.';
  if (quote === 'accepted') {
    if (job === 'in_progress')           return 'Time to submit proof of delivery.';
    if (job === 'awaiting_confirmation') return 'Waiting on client approval.';
    if (job === 'completed')             return 'Payment settled.';
  }
  return null;
}

export default function MyBids() {

  const r = useRouter();
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState('all');

  const fetchBids = useCallback(
    () => API.bids?.list?.().then((x) => x.data || []) ?? Promise.resolve([]),
    []
  );
  const { data, loading, refreshing, error, refresh, reload } = useAsync(fetchBids, []);
  useRefreshOnFocus(refresh);


  const sorted = useMemo(() => {
    const list = [...(data || [])];
    list.sort((a, b) => {
      const tA = new Date(
        a.updatedAt || a.updated_at || a.createdAt || a.created_at || 0
      ).getTime();
      const tB = new Date(
        b.updatedAt || b.updated_at || b.createdAt || b.created_at || 0
      ).getTime();
      return tB - tA;
    });
    return list;
  }, [data]);

  const counts = useMemo(() => {
    const base = { all: sorted.length };
    for (const f of FILTERS) {
      if (f.key === 'all') continue;
      base[f.key] = sorted.filter((b) => bucketFor(b) === f.key).length;
    }
    return base;
  }, [sorted]);

  const stats = useMemo(() => {
    const won = counts.won || 0;
    const lost = counts.lost || 0;
    const active =
      (counts.submitted || 0) +
      (counts.in_progress || 0) +
      (counts.action || 0);
    const total = won + lost;
    const winRate = total > 0 ? Math.round((won / total) * 100) : null;
    return { active, won, lost, winRate };
  }, [counts]);

  const items = useMemo(() => {
    if (filter === 'all') return sorted;
    return sorted.filter((b) => bucketFor(b) === filter);
  }, [sorted, filter]);

  const renderItem = useCallback(
    ({ item }) => (
      <BidCard
        item={item}
        C={C}
        radius={radius}
        isDark={isDark}
        onPress={() => r.push(`/job/${item.job_id || item.jobId}`)}
      />
    ),
    [C, radius, isDark, r]
  );

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="My bids" subtitle="QUOTE PIPELINE" />

      {/* ── Filter strip ── */}
      <View style={styles.tabsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabs}
        >
          {FILTERS.map((f) => {
            const active = filter === f.key;
            const count = counts[f.key] ?? 0;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.tab,
                  {
                    backgroundColor: active ? C.text : 'transparent',
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text
                  style={[styles.tabLabel, { color: active ? C.bg : C.muted }]}
                >
                  {f.label}
                </Text>
                {count > 0 && (
                  <Text
                    style={[styles.tabCount, { color: active ? C.bg : C.muted }]}
                  >
                    {count}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading && !refreshing ? (
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
          <Text style={[styles.centerText, { color: C.muted }]}>
            Loading bids…
          </Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <View style={[styles.centerIcon, { backgroundColor: C.surfaceAlt }]}>
            <Ionicons name="cloud-offline-outline" size={26} color={C.muted} />
          </View>
          <Text style={[styles.centerTitle, { color: C.text }]}>
            Couldn’t load bids
          </Text>
          <Text style={[styles.centerText, { color: C.muted }]}>{error}</Text>
          <Pressable
            onPress={reload}
            style={({ pressed }) => [
              styles.retryBtn,
              { borderColor: C.border, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Ionicons name="refresh" size={14} color={C.primary} />
            <Text style={[styles.retryText, { color: C.primary }]}>
              Try again
            </Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(x) => String(x.id)}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insets.bottom + 100 },
          ]}
          ListHeaderComponent={
            sorted.length > 0 ? (
              <PipelineStats
                C={C}
                radius={radius}
                isDark={isDark}
                stats={stats}
              />
            ) : null
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={C.muted}
              colors={[C.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <View
                style={[styles.emptyIcon, { backgroundColor: C.surfaceAlt }]}
              >
                <Ionicons name="pricetags-outline" size={28} color={C.muted} />
              </View>
              <Text style={[styles.emptyTitle, { color: C.text }]}>
                {filter === 'all'
                  ? 'No bids yet'
                  : `No ${labelFor(filter).toLowerCase()} bids`}
              </Text>
              <Text style={[styles.emptySub, { color: C.muted }]}>
                {filter === 'all'
                  ? 'Browse the jobs board and send your first quote — it takes under 2 minutes.'
                  : 'Nothing in this stage right now. Try another filter.'}
              </Text>
              {filter === 'all' ? (
                <Pressable
                  onPress={() => r.push('/(tabs-pro)/jobs-board')}
                  style={({ pressed }) => [
                    styles.emptyCta,
                    { backgroundColor: C.primary, opacity: pressed ? 0.9 : 1 },
                  ]}
                >
                  <Ionicons name="search" size={14} color="#fff" />
                  <Text style={styles.emptyCtaText}>Browse jobs</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => setFilter('all')}
                  style={({ pressed }) => [
                    styles.emptyCta,
                    {
                      backgroundColor: 'transparent',
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: C.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons name="close" size={14} color={C.text} />
                  <Text style={[styles.emptyCtaText, { color: C.text }]}>
                    Clear filter
                  </Text>
                </Pressable>
              )}
            </View>
          }
        />
      )}
    </View>
  );
}

/* ────────────────────────────────────────────────────────────
   Pipeline stats strip
   ──────────────────────────────────────────────────────────── */
function PipelineStats({ C, radius, isDark, stats }) {
  return (
    <View
      style={[
        styles.statsCard,
        {
          backgroundColor: C.surface,
          borderColor: C.border,
          borderRadius: radius.lg,
        },
      ]}
    >
      <Stat
        C={C}
        label="ACTIVE"
        value={String(stats.active)}
        accent={C.info}
        isDark={isDark}
      />
      <View style={[styles.statDivider, { backgroundColor: C.border }]} />
      <Stat
        C={C}
        label="WON"
        value={String(stats.won)}
        accent={C.success}
        isDark={isDark}
      />
      <View style={[styles.statDivider, { backgroundColor: C.border }]} />
      <Stat
        C={C}
        label="LOST"
        value={String(stats.lost)}
        accent={C.danger}
        isDark={isDark}
      />
      <View style={[styles.statDivider, { backgroundColor: C.border }]} />
      <Stat
        C={C}
        label="WIN RATE"
        value={stats.winRate == null ? '—' : `${stats.winRate}%`}
        accent={C.text}
        isDark={isDark}
      />
    </View>
  );
}

function Stat({ C, label, value, accent, isDark }) {
  return (
    <View style={styles.statItem}>
      <View style={styles.statTop}>
        <View style={[styles.statDot, { backgroundColor: accent }]} />
        <Text style={[styles.statLabel, { color: C.muted }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={[styles.statValue, { color: C.text }]}>{value}</Text>
    </View>
  );
}

/* ────────────────────────────────────────────────────────────
   BidCard
   ──────────────────────────────────────────────────────────── */
function BidCard({ item, C, radius, isDark, onPress }) {
  const display = displayStatusFor(item);
  const hint = hintFor(item);

  const toneColor =
    {
      info: C.info,
      warning: C.warning,
      success: C.success,
      danger: C.danger,
      muted: C.muted,
    }[display.tone] || C.muted;

  const amountCents =
    item.amountCents ??
    item.amount_cents ??
    (item.amount ? item.amount * 100 : 0);
  const amount = formatMoney(amountCents / 100);

  const jobTitle = item.job_title || item.job?.title || 'Job';
  const clientName =
    item.job?.client?.profile?.fullName ||
    item.client_name ||
    item.client ||
    null;

  const when = relativeTime(
    item.updatedAt || item.updated_at || item.createdAt || item.created_at
  );

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${jobTitle}. ${amount}. Status ${display.label}.`}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: C.surface,
          borderColor: C.border,
          borderRadius: radius.lg,
          opacity: pressed ? 0.92 : 1,
          transform: [{ scale: pressed ? 0.995 : 1 }],
        },
      ]}
    >
      {/* Top: status pill + timestamp */}
      <View style={styles.cardTop}>
        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: withAlpha(toneColor, isDark ? 0.18 : 0.1),
              borderColor: withAlpha(toneColor, 0.3),
            },
          ]}
        >
          <View style={[styles.statusDot, { backgroundColor: toneColor }]} />
          <Text style={[styles.statusText, { color: toneColor }]}>
            {display.label.toUpperCase()}
          </Text>
        </View>
        <Text style={[styles.timeText, { color: C.muted }]}>{when}</Text>
      </View>

      {/* Job title */}
      <Text style={[styles.cardTitle, { color: C.text }]} numberOfLines={2}>
        {jobTitle}
      </Text>

      {!!clientName && (
        <Text style={[styles.cardClient, { color: C.muted }]} numberOfLines={1}>
          {clientName}
        </Text>
      )}

      {/* Amount row */}
      <View style={[styles.statsRow, { borderTopColor: C.border }]}>
        <View style={styles.statCol}>
          <Text style={[styles.statEyebrow, { color: C.muted }]}>
            YOUR QUOTE
          </Text>
          <Text style={[styles.statBig, { color: C.text }]}>{amount}</Text>
        </View>
      </View>

      {/* Message */}
      {(item.message || item.note) && (
        <Text style={[styles.cardNote, { color: C.muted }]} numberOfLines={2}>
          {item.message || item.note}
        </Text>
      )}

      {/* Inline hint */}
      {!!hint && (
        <View
          style={[
            styles.hintRow,
            {
              backgroundColor: withAlpha(toneColor, isDark ? 0.1 : 0.06),
              borderColor: withAlpha(toneColor, 0.18),
            },
          ]}
        >
          <Ionicons
            name="information-circle-outline"
            size={13}
            color={toneColor}
          />
          <Text
            style={[styles.hintText, { color: toneColor }]}
            numberOfLines={2}
          >
            {hint}
          </Text>
        </View>
      )}

      {/* Footer */}
      <View style={styles.cardFoot}>
        <Text style={[styles.cardFootText, { color: C.primary }]}>
          View details
        </Text>
        <Ionicons name="chevron-forward" size={14} color={C.primary} />
      </View>
    </Pressable>
  );
}

/* ────────────────────────────────────────────────────────────
   Helpers
   ──────────────────────────────────────────────────────────── */
function labelFor(key) {
  return FILTERS.find((f) => f.key === key)?.label ?? key;
}

function relativeTime(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.round(days / 7);
  return `${weeks}w ago`;
}

/* ────────────────────────────────────────────────────────────
   Styles
   ──────────────────────────────────────────────────────────── */
const styles = StyleSheet.create({
  root: { flex: 1 },

  /* Tabs */
  tabsWrap: {
    paddingTop: 4,
    paddingBottom: 12,
  },
  tabs: {
    paddingHorizontal: 20,
    gap: 6,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  tabCount: {
    fontSize: 10.5,
    fontWeight: '800',
    opacity: 0.75,
  },

  /* List */
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
  },

  /* Pipeline stats */
  statsCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    padding: 14,
    marginBottom: 14,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  statItem: {
    flex: 1,
    gap: 6,
  },
  statTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    marginHorizontal: 8,
  },

  /* Bid card */
  card: {
    padding: 16,
    marginBottom: 10,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  timeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.3,
    lineHeight: 20,
  },
  cardClient: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 3,
  },

  statsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    marginTop: 12,
    gap: 12,
  },
  statCol: {
    flex: 1,
    gap: 3,
  },
  statEyebrow: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  statBig: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.4,
  },

  cardNote: {
    fontSize: 12,
    lineHeight: 16.5,
    marginTop: 12,
  },

  hintRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 12,
  },
  hintText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 15,
  },

  cardFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  cardFootText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: -0.1,
  },

  /* Center states */
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 40,
  },
  centerIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  centerTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  centerText: {
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 17,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 6,
  },
  retryText: {
    fontSize: 13,
    fontWeight: '700',
  },

  /* Empty */
  empty: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 48,
    paddingHorizontal: 20,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    maxWidth: 300,
    lineHeight: 17.5,
  },
  emptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    marginTop: 10,
  },
  emptyCtaText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
});