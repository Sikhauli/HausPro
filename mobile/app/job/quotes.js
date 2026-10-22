import React, { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, Pressable,
  ActivityIndicator, RefreshControl, ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAuth } from '../../src/providers/AuthProvider';
import { useAsync } from '../../src/hooks/useAsync';
import { API } from '../../src/lib/api';
import { resolveQuoteStatus } from '../../src/lib/jobState';
import { formatMoney } from '../../src/lib/format';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'declined', label: 'Declined' },
];

export default function AllQuotes() {
  const r = useRouter();
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    const jobsRes = await API.jobs.list();
    const jobs = jobsRes.data || [];

    const withQuotes = await Promise.all(
      jobs.map(async (job) => {
        try {
          const q = await API.jobs.quotes(job.id);
          return { job, quotes: q.data || [] };
        } catch {
          return { job, quotes: [] };
        }
      }),
    );

    const rows = [];
    withQuotes.forEach(({ job, quotes }) => {
      quotes.forEach((quote) => rows.push({ ...quote, job }));
    });

    rows.sort((a, b) => {
      const tA = new Date(a.created_at || a.createdAt || 0).getTime();
      const tB = new Date(b.created_at || b.createdAt || 0).getTime();
      if (tB !== tA) return tB - tA;
      return String(b.id).localeCompare(String(a.id));
    });

    return rows;
  }, []);

  const { data, loading, refreshing, error, refresh, reload } =
    useAsync(load, []);

  const sorted = data || [];

  const counts = useMemo(() => {
    const base = { all: sorted.length };
    for (const f of FILTERS) {
      if (f.key === 'all') continue;
      base[f.key] = sorted.filter((q) => {
        const s = resolveQuoteStatus(q.status);
        const key = String(s?.tone === 'success' ? 'accepted' :
                            s?.tone === 'warning' ? 'shortlisted' :
                            s?.tone === 'danger' ? 'declined' : 'pending');
        return key === f.key;
      }).length;
    }
    return base;
  }, [sorted]);

  const summary = useMemo(() => {
    const total = sorted.length;
    const jobsWithQuotes = new Set(sorted.map((q) => q.job?.id)).size;
    const shortlisted = counts.shortlisted || 0;
    return { total, jobsWithQuotes, shortlisted };
  }, [sorted, counts]);

  const items = useMemo(() => {
    if (filter === 'all') return sorted;
    return sorted.filter((q) => {
      const s = resolveQuoteStatus(q.status);
      const key = String(s?.tone === 'success' ? 'accepted' :
                          s?.tone === 'warning' ? 'shortlisted' :
                          s?.tone === 'danger' ? 'declined' : 'pending');
      return key === filter;
    });
  }, [sorted, filter]);

  const renderItem = useCallback(
    ({ item }) => {
      const status = resolveQuoteStatus(item.status);
      const toneColor = {
        success: C.success,
        warning: C.warning,
        danger: C.danger,
        info: C.info,
        muted: C.muted,
      }[status.tone] || C.info;
      const amountCents = Number(item.amount_cents ?? item.amountCents ?? 0);
      const amount = formatMoney(amountCents / 100);
      const estimatedHours = Number(item.estimatedHours ?? item.estimated_hours ?? 0) || null;
      const proId = item.pro_id || item.proId || item.pro?.id;
      const proName =
        item.pro_name ||
        item.pro?.profile?.fullName ||
        item.pro?.username ||
        'Professional';
      const when = relativeTime(item.created_at || item.createdAt);

      return (
        <Pressable
          onPress={() => r.push(`/job/${item.job.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`Quote from ${proName}. ${amount}.`}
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
                {String(status.label || '').toUpperCase()}
              </Text>
            </View>
            {!!when && (
              <Text style={[styles.timeText, { color: C.muted }]}>{when}</Text>
            )}
          </View>

          {/* Job title + amount row */}
          <View style={styles.titleRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.jobEyebrow, { color: C.muted }]}>FOR JOB</Text>
              <Text
                style={[styles.jobTitle, { color: C.text }]}
                numberOfLines={2}
              >
                {item.job.title || 'Job'}
              </Text>
            </View>
            <View style={styles.amountBlock}>
              <Text style={[styles.amountEyebrow, { color: C.muted }]}>QUOTE</Text>
              <Text style={[styles.amount, { color: C.text }]}>{amount}</Text>
              {!!estimatedHours && (
                <Text style={[styles.amountEstimate, { color: C.muted }]}>
                  ≈ {estimatedHours}h work
                </Text>
              )}
            </View>
          </View>

          {/* Pro identity */}
          <View style={[styles.proRow, { borderTopColor: C.border }]}>
            <View style={[styles.proAvatar, { backgroundColor: C.surfaceAlt }]}>
              <Ionicons name="person" size={12} color={C.muted} />
            </View>
            <Text style={[styles.proName, { color: C.text }]} numberOfLines={1}>
              {proName}
            </Text>
            {!!proId && (
              <Pressable
                onPress={(e) => {
                  if (e && e.stopPropagation) e.stopPropagation();
                  r.push(`/portfolio/${proId}`);
                }}
                accessibilityRole="button"
                accessibilityLabel={`View ${proName}'s portfolio`}
                style={({ pressed }) => [
                  styles.portfolioLink,
                  { borderColor: C.border, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons name="images-outline" size={11} color={C.primary} />
                <Text style={[styles.portfolioLinkText, { color: C.primary }]}>
                  View portfolio
                </Text>
              </Pressable>
            )}
          </View>

          {/* Message */}
          {!!item.message && (
            <Text
              style={[styles.message, { color: C.muted }]}
              numberOfLines={2}
            >
              {item.message}
            </Text>
          )}

          {/* Footer affordance */}
          <View style={styles.cardFoot}>
            <Text style={[styles.cardFootText, { color: C.primary }]}>
              Review quote
            </Text>
            <Ionicons name="chevron-forward" size={14} color={C.primary} />
          </View>
        </Pressable>
      );
    },
    [r, C, radius, isDark],
  );

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Quotes" subtitle="Across your jobs" showBack />

      {/* ── Filter tab strip ── */}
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
            Loading quotes…
          </Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <View style={[styles.centerIcon, { backgroundColor: C.surfaceAlt }]}>
            <Ionicons name="cloud-offline-outline" size={26} color={C.muted} />
          </View>
          <Text style={[styles.centerTitle, { color: C.text }]}>
            Couldn’t load quotes
          </Text>
          <Text style={[styles.centerText, { color: C.muted }]}>{error}</Text>
          <Pressable
            onPress={reload}
            style={({ pressed }) => [
              styles.retryBtn,
              {
                borderColor: C.border,
                borderRadius: radius.md,
                opacity: pressed ? 0.85 : 1,
              },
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
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            sorted.length > 0 ? (
              <SummaryStrip C={C} radius={radius} summary={summary} />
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
                style={[
                  styles.emptyIcon,
                  { backgroundColor: C.surfaceAlt, borderRadius: radius.lg },
                ]}
              >
                <Ionicons name="pricetags-outline" size={26} color={C.muted} />
              </View>
              <Text style={[styles.emptyTitle, { color: C.text }]}>
                {filter === 'all' ? 'No quotes yet' : `No ${labelFor(filter).toLowerCase()} quotes`}
              </Text>
              <Text style={[styles.emptySub, { color: C.muted }]}>
                {filter === 'all'
                  ? 'Quotes from professionals on your jobs will appear here — post a job to get started.'
                  : 'Nothing in this stage right now. Try another filter.'}
              </Text>
              {filter === 'all' ? (
                <Pressable
                  onPress={() => r.push('/job/post')}
                  style={({ pressed }) => [
                    styles.emptyCta,
                    { backgroundColor: C.primary, opacity: pressed ? 0.9 : 1 },
                  ]}
                >
                  <Ionicons name="add" size={14} color="#fff" />
                  <Text style={styles.emptyCtaText}>Post a job</Text>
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

/* ── Summary strip ── */
function SummaryStrip({ C, radius, summary }) {
  return (
    <View
      style={[
        styles.summaryCard,
        {
          backgroundColor: C.surface,
          borderColor: C.border,
          borderRadius: radius.lg,
        },
      ]}
    >
      <SummaryStat C={C} label="TOTAL QUOTES" value={String(summary.total)} accent={C.primary} />
      <View style={[styles.summaryDivider, { backgroundColor: C.border }]} />
      <SummaryStat C={C} label="JOBS HIT" value={String(summary.jobsWithQuotes)} accent={C.info} />
      <View style={[styles.summaryDivider, { backgroundColor: C.border }]} />
      <SummaryStat C={C} label="SHORTLISTED" value={String(summary.shortlisted)} accent={C.warning} />
    </View>
  );
}

function SummaryStat({ C, label, value, accent }) {
  return (
    <View style={styles.summaryItem}>
      <View style={styles.summaryTop}>
        <View style={[styles.summaryDot, { backgroundColor: accent }]} />
        <Text style={[styles.summaryLabel, { color: C.muted }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={[styles.summaryValue, { color: C.text }]}>{value}</Text>
    </View>
  );
}

/* ── Helpers ── */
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

function withAlpha(hex, alpha) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  /* Tabs */
  tabsWrap: { paddingTop: 4, paddingBottom: 12 },
  tabs: { paddingHorizontal: 20, gap: 6 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  tabLabel: { fontSize: 12, fontWeight: '700', letterSpacing: -0.1 },
  tabCount: { fontSize: 10.5, fontWeight: '800', opacity: 0.75 },

  /* List */
  listContent: { paddingHorizontal: 20, paddingTop: 4 },

  /* Summary */
  summaryCard: {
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
  summaryItem: { flex: 1, gap: 6 },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  summaryDot: { width: 6, height: 6, borderRadius: 3 },
  summaryLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  summaryValue: { fontSize: 18, fontWeight: '800', letterSpacing: -0.5 },
  summaryDivider: { width: StyleSheet.hairlineWidth, marginHorizontal: 8 },

  /* Card */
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
    marginBottom: 12,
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
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
  timeText: { fontSize: 11, fontWeight: '600' },

  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  jobEyebrow: { fontSize: 9.5, fontWeight: '800', letterSpacing: 1.2 },
  jobTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.3,
    lineHeight: 20,
  },
  amountBlock: { alignItems: 'flex-end', gap: 3 },
  amountEyebrow: { fontSize: 9.5, fontWeight: '800', letterSpacing: 1.2 },
  amount: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5 },
  amountEstimate: { fontSize: 10.5, fontWeight: '700' },

  proRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    marginTop: 12,
  },
  proAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proName: { flex: 1, fontSize: 12.5, fontWeight: '700' },
  portfolioLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  portfolioLinkText: { fontSize: 10.5, fontWeight: '700' },

  message: { fontSize: 12.5, lineHeight: 17, marginTop: 10 },
  cardFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  cardFootText: { fontSize: 12, fontWeight: '800', letterSpacing: -0.1 },

  /* Center states */
  center: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    gap: 10, padding: 40,
  },
  centerIcon: {
    width: 56, height: 56, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center', marginBottom: 4,
  },
  centerTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  centerText: {
    fontSize: 12.5, fontWeight: '600',
    textAlign: 'center', maxWidth: 280, lineHeight: 17,
  },
  retryBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 9,
    borderWidth: StyleSheet.hairlineWidth, marginTop: 6,
  },
  retryText: { fontSize: 12.5, fontWeight: '700' },

  /* Empty */
  empty: { alignItems: 'center', gap: 8, paddingVertical: 48, paddingHorizontal: 20 },
  emptyIcon: {
    width: 64, height: 64,
    alignItems: 'center', justifyContent: 'center', marginBottom: 6,
  },
  emptyTitle: { fontSize: 15.5, fontWeight: '800', letterSpacing: -0.2 },
  emptySub: {
    fontSize: 12.5, textAlign: 'center',
    maxWidth: 300, lineHeight: 17.5,
  },
  emptyCta: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 16, paddingVertical: 11,
    borderRadius: 12, marginTop: 10,
  },
  emptyCtaText: {
    color: '#fff', fontSize: 13, fontWeight: '800', letterSpacing: -0.1,
  },
});