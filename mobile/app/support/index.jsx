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
import { useQuery } from '@tanstack/react-query';

import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { withAlpha } from '../../src/lib/color';
import { typedApi, SupportTicket } from '../../src/core/api/client';
import { queryKeys } from '../../src/core/api/queryKeys';

const TOPICS = [
  { key: 'account', label: 'Account', icon: 'person-outline' },
  { key: 'payments', label: 'Payments', icon: 'card-outline' },
  { key: 'jobs', label: 'Jobs', icon: 'briefcase-outline' },
  { key: 'verification', label: 'Verification', icon: 'shield-checkmark-outline' },
  { key: 'safety', label: 'Safety', icon: 'warning-outline' },
];

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'resolved', label: 'Resolved' },
];

const OPEN_STATUSES = ['OPEN', 'WAITING_ON_USER', 'WAITING_ON_AGENT', 'IN_PROGRESS'];

export default function SupportCenter() {
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [filter, setFilter] = useState('all');

  const q = useQuery({
    queryKey: queryKeys.supportTickets,
    queryFn: typedApi.support.list,
  });

  const sorted = useMemo(() => {
    const list = [...(q.data ?? [])];
    list.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    return list;
  }, [q.data]);

  const counts = useMemo(() => {
    const all = sorted.length;
    const open = sorted.filter((t) => OPEN_STATUSES.includes(t.status)).length;
    return { all, open, resolved: all - open };
  }, [sorted]);

  const items = useMemo(() => {
    if (filter === 'all') return sorted;
    if (filter === 'open')
      return sorted.filter((t) => OPEN_STATUSES.includes(t.status));
    return sorted.filter((t) => !OPEN_STATUSES.includes(t.status));
  }, [sorted, filter]);

  const openTicket = useCallback(
    (topic) => {
      router.push({
        pathname: '/support/new',
        params: topic ? { topic } : {},
      });
    },
    [router],
  );

  const renderItem = useCallback(
    ({ item }) => (
      <TicketCard
        item={item}
        C={C}
        radius={radius}
        isDark={isDark}
        onPress={() => router.push(`/support/${item.id}`)}
      />
    ),
    [C, radius, isDark, router],
  );

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Help & support" subtitle="SUPPORT CENTRE" showBack />

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: insets.bottom + 100 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={q.isRefetching}
            onRefresh={() => q.refetch()}
            tintColor={C.muted}
            colors={[C.primary]}
          />
        }
        ListHeaderComponent={
          <>
            {/* ── Hero card ── */}
            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor: C.surface,
                  borderColor: C.border,
                  borderRadius: radius.xl,
                },
              ]}
            >
              <View style={styles.heroHead}>
                <View
                  style={[
                    styles.heroIcon,
                    {
                      backgroundColor: withAlpha(C.primary, isDark ? 0.16 : 0.10),
                      borderRadius: radius.md,
                    },
                  ]}
                >
                  <Ionicons name="headset-outline" size={20} color={C.primary} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.heroTitle, { color: C.text }]}>
                    How can we help?
                  </Text>
                  <Text style={[styles.heroSub, { color: C.muted }]}>
                    Secure support for account, payment, job, and safety issues.
                  </Text>
                </View>
              </View>

              {/* Topic chips */}
              <View style={styles.topicRow}>
                {TOPICS.map((t) => (
                  <Pressable
                    key={t.key}
                    onPress={() => openTicket(t.key)}
                    accessibilityRole="button"
                    accessibilityLabel={`Create ${t.label} ticket`}
                    style={({ pressed }) => [
                      styles.topicChip,
                      {
                        backgroundColor: C.surfaceAlt,
                        borderColor: C.border,
                        borderRadius: radius.pill,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <Ionicons name={t.icon} size={12} color={C.muted} />
                    <Text style={[styles.topicText, { color: C.text }]}>
                      {t.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Primary CTA */}
              <Pressable
                onPress={() => openTicket()}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    backgroundColor: C.primary,
                    borderRadius: radius.md,
                    opacity: pressed ? 0.9 : 1,
                  },
                ]}
              >
                <Ionicons name="add-circle-outline" size={16} color="#fff" />
                <Text style={styles.primaryBtnText}>Create support ticket</Text>
              </Pressable>

              <Text style={[styles.heroFootnote, { color: C.muted }]}>
                Payment and job disputes use the dedicated dispute flow, not this
                form.
              </Text>
            </View>

            {/* ── Section head ── */}
            <View style={styles.sectionHead}>
              <Text style={[styles.sectionTitle, { color: C.text }]}>
                Your tickets
              </Text>
              {counts.all > 0 && (
                <Text style={[styles.sectionCount, { color: C.muted }]}>
                  {counts.all}
                </Text>
              )}
            </View>

            {/* ── Filter tabs ── */}
            {counts.all > 0 && (
              <View style={styles.tabsRow}>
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
                        style={[
                          styles.tabLabel,
                          { color: active ? C.bg : C.muted },
                        ]}
                      >
                        {f.label}
                      </Text>
                      {count > 0 && (
                        <Text
                          style={[
                            styles.tabCount,
                            { color: active ? C.bg : C.muted },
                          ]}
                        >
                          {count}
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* ── Loading state ── */}
            {q.isLoading && !q.isRefetching && (
              <View style={styles.center}>
                <ActivityIndicator color={C.primary} />
                <Text style={[styles.centerText, { color: C.muted }]}>
                  Loading your tickets…
                </Text>
              </View>
            )}

            {/* ── Error state ── */}
            {q.isError && !q.isLoading && (
              <View style={styles.center}>
                <View
                  style={[styles.centerIcon, { backgroundColor: C.surfaceAlt }]}
                >
                  <Ionicons name="cloud-offline-outline" size={24} color={C.muted} />
                </View>
                <Text style={[styles.centerTitle, { color: C.text }]}>
                  Couldn’t load tickets
                </Text>
                <Text style={[styles.centerText, { color: C.muted }]}>
                  Check your connection and try again.
                </Text>
                <Pressable
                  onPress={() => q.refetch()}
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
            )}
          </>
        }
        ListEmptyComponent={
          !q.isLoading && !q.isError && items.length === 0 ? (
            <View style={styles.empty}>
              <View
                style={[
                  styles.emptyIcon,
                  { backgroundColor: C.surfaceAlt, borderRadius: radius.lg },
                ]}
              >
                <Ionicons
                  name={
                    filter === 'all'
                      ? 'chatbox-ellipses-outline'
                      : 'funnel-outline'
                  }
                  size={26}
                  color={C.muted}
                />
              </View>
              <Text style={[styles.emptyTitle, { color: C.text }]}>
                {filter === 'all'
                  ? 'No tickets yet'
                  : `No ${filter} tickets`}
              </Text>
              <Text style={[styles.emptySub, { color: C.muted }]}>
                {filter === 'all'
                  ? 'Your support conversations will appear here. Start one above if you need help.'
                  : 'Nothing in this filter right now.'}
              </Text>
              {filter !== 'all' && (
                <Pressable
                  onPress={() => setFilter('all')}
                  style={({ pressed }) => [
                    styles.emptyBtn,
                    {
                      borderColor: C.border,
                      borderRadius: radius.md,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.emptyBtnText, { color: C.text }]}>
                    Show all tickets
                  </Text>
                </Pressable>
              )}
            </View>
          ) : null
        }
      />
    </View>
  );
}

/* ── Ticket card ── */
function TicketCard({ item, C, radius, isDark, onPress }) {
  const status = String(item.status || '').toUpperCase();
  const tone =
    status === 'RESOLVED' || status === 'CLOSED'
      ? C.success
      : status === 'WAITING_ON_USER'
      ? C.warning
      : C.primary;
  const label = status.replaceAll('_', ' ');

  const messageCount =
    item._count?.messages ?? item.messages?.length ?? 0;
  const preview = item.lastMessage?.body || item.messages?.[0]?.body || null;
  const category = item.category || 'General';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.subject}, ${label}`}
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
      {/* Top: status pill + time */}
      <View style={styles.cardTop}>
        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: withAlpha(tone, isDark ? 0.18 : 0.10),
              borderColor: withAlpha(tone, 0.30),
            },
          ]}
        >
          <View style={[styles.statusDot, { backgroundColor: tone }]} />
          <Text style={[styles.statusText, { color: tone }]}>{label}</Text>
        </View>
        <Text style={[styles.timeText, { color: C.muted }]}>
          {relativeTime(item.updatedAt)}
        </Text>
      </View>

      {/* Subject */}
      <Text
        style={[styles.cardSubject, { color: C.text }]}
        numberOfLines={2}
      >
        {item.subject}
      </Text>

      {/* Preview */}
      {!!preview && (
        <Text
          style={[styles.cardPreview, { color: C.muted }]}
          numberOfLines={2}
        >
          {preview}
        </Text>
      )}

      {/* Meta row */}
      <View style={[styles.metaRow, { borderTopColor: C.border }]}>
        <View style={styles.metaItem}>
          <Ionicons name="pricetag-outline" size={11} color={C.muted} />
          <Text style={[styles.metaText, { color: C.muted }]} numberOfLines={1}>
            {category}
          </Text>
        </View>
        <View style={[styles.metaDot, { backgroundColor: C.border }]} />
        <View style={styles.metaItem}>
          <Ionicons name="chatbubble-outline" size={11} color={C.muted} />
          <Text style={[styles.metaText, { color: C.muted }]}>
            {messageCount} {messageCount === 1 ? 'message' : 'messages'}
          </Text>
        </View>
        <Ionicons
          name="chevron-forward"
          size={14}
          color={C.muted}
          style={{ marginLeft: 'auto' }}
        />
      </View>
    </Pressable>
  );
}

/* ── Helpers ── */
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
  if (weeks < 4) return `${weeks}w ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingTop: 8 },

  /* Hero card */
  heroCard: {
    padding: 16,
    gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 22,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 1,
  },
  heroHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroSub: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },

  /* Topic chips */
  topicRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  topicChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  topicText: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },

  /* Primary button */
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
  },
  primaryBtnText: {
    color: '#fff',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  heroFootnote: {
    fontSize: 10.5,
    lineHeight: 14.5,
    fontWeight: '500',
    textAlign: 'center',
    paddingHorizontal: 6,
  },

  /* Section head */
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  sectionCount: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },

  /* Filter tabs */
  tabsRow: { flexDirection: 'row', gap: 6, marginBottom: 12 },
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

  /* Ticket card */
  card: {
    padding: 14,
    marginBottom: 10,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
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
    paddingVertical: 3.5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statusDot: { width: 5, height: 5, borderRadius: 3 },
  statusText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  timeText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  cardSubject: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 19,
  },
  cardPreview: {
    fontSize: 12,
    lineHeight: 16.5,
    fontWeight: '500',
    marginTop: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    marginTop: 12,
  },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 11, fontWeight: '600' },
  metaDot: { width: 3, height: 3, borderRadius: 2 },

  /* Center states */
  center: {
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
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 6,
  },
  retryText: { fontSize: 12.5, fontWeight: '700' },

  /* Empty */
  empty: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    maxWidth: 300,
    lineHeight: 17,
  },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 10,
  },
  emptyBtnText: { fontSize: 12.5, fontWeight: '800' },
});