import React, { useCallback, useMemo, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAsync } from '../../src/hooks/useAsync';
import { API } from '../../src/lib/api';
import { formatMoney } from '../../src/lib/format';

const SORTS = [
  { key: 'recent', label: 'Newest' },
  { key: 'nearby', label: 'Nearby' },
  { key: 'budget', label: 'Budget' },
];

export default function Board() {
  const r = useRouter();
  const { colors: C, radius } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [sort, setSort] = useState('recent');

  const fetchJobs = useCallback(
    () => API.jobs.list({ role: 'pro' }).then((x) => x.data || []),
    []
  );
  const { data, loading, refreshing, error, refresh, reload } = useAsync(fetchJobs, []);

  const items = useMemo(() => {
    const list = [...(data || [])];
    if (sort === 'budget') {
      list.sort((a, b) => Number(b.budget || 0) - Number(a.budget || 0));
    } else if (sort === 'nearby') {
      list.sort((a, b) => String(a.distance || '').localeCompare(String(b.distance || '')));
    } else {
      list.sort(
        (a, b) =>
          new Date(b.createdAt || b.created_at || 0) -
          new Date(a.createdAt || a.created_at || 0)
      );
    }
    return list;
  }, [data, sort]);

  const activeSortLabel = SORTS.find((s) => s.key === sort)?.label ?? 'Newest';
  const resultCount = items.length;

  const renderItem = useCallback(
    ({ item }) => (
      <JobCard
        item={item}
        C={C}
        radius={radius}
        onPress={() => r.push(`/job/${item.id}`)}
      />
    ),
    [C, radius, r]
  );

  const listHeader = (
    <View style={styles.listHead}>
      <Text style={[styles.listHeadTitle, { color: C.muted }]}>
        {resultCount} {resultCount === 1 ? 'JOB' : 'JOBS'} · {activeSortLabel.toUpperCase()}
      </Text>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Jobs board" subtitle="OPEN REQUESTS" />

      {/* ── Sort toolbar ── */}
      <View style={styles.toolbar}>
        <View style={styles.segmented}>
          {SORTS.map((s) => {
            const active = sort === s.key;
            return (
              <Pressable
                key={s.key}
                onPress={() => setSort(s.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.segment,
                  {
                    backgroundColor: active ? C.surface : 'transparent',
                    borderColor: active ? C.border : 'transparent',
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? C.text : C.muted },
                  ]}
                >
                  {s.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {loading && !refreshing ? (
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
          <Text style={[styles.centerText, { color: C.muted }]}>
            Loading open jobs…
          </Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <View style={[styles.centerIcon, { backgroundColor: C.surfaceAlt }]}>
            <Ionicons name="cloud-offline-outline" size={26} color={C.muted} />
          </View>
          <Text style={[styles.centerTitle, { color: C.text }]}>
            Couldn’t load jobs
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
            <Text style={[styles.retryText, { color: C.primary }]}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(x) => String(x.id)}
          renderItem={renderItem}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          updateCellsBatchingPeriod={50}
          windowSize={7}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insets.bottom + 100 },
          ]}
          ListHeaderComponent={items.length > 0 ? listHeader : null}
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
              <View style={[styles.emptyIcon, { backgroundColor: C.surfaceAlt }]}>
                <Ionicons name="briefcase-outline" size={28} color={C.muted} />
              </View>
              <Text style={[styles.emptyTitle, { color: C.text }]}>
                No open jobs right now
              </Text>
              <Text style={[styles.emptySub, { color: C.muted }]}>
                New requests appear here the moment clients post them. Pull down to refresh, or share your profile to get discovered.
              </Text>
              <Pressable
                onPress={() => r.push('/(tabs-pro)/profile')}
                style={({ pressed }) => [
                  styles.emptyBtn,
                  { backgroundColor: C.primary, opacity: pressed ? 0.9 : 1 },
                ]}
              >
                <Text style={styles.emptyBtnText}>Polish my profile</Text>
                <Ionicons name="arrow-forward" size={14} color="#fff" />
              </Pressable>
            </View>
          }
        />
      )}
    </View>
  );
}

/* ── JobCard ── */
function JobCard({ item, C, radius, onPress }) {
  const budget =
    item.budget != null
      ? formatMoney(item.budget)
      : item.amountCents != null
      ? formatMoney(Number(item.amountCents) / 100)
      : 'TBD';

  const status = String(item.status || 'open').toLowerCase();
  const showStatus = status !== 'open';
  const skills = item.skills || [];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.title || 'Job'}. ${budget}.`}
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
      {/* Top row: title + budget */}
      <View style={styles.cardTop}>
        <Text
          style={[styles.cardTitle, { color: C.text }]}
          numberOfLines={2}
        >
          {item.title || 'Open job'}
        </Text>
        <View style={styles.budgetBlock}>
          <Text style={[styles.budgetValue, { color: C.text }]}>{budget}</Text>
          <Text style={[styles.budgetLabel, { color: C.muted }]}>BUDGET</Text>
        </View>
      </View>

      {/* Status pill (only when not plain "open") */}
      {showStatus && (
        <View style={styles.statusRow}>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: withAlpha(C.primary, 0.12),
                borderColor: withAlpha(C.primary, 0.28),
              },
            ]}
          >
            <Text style={[styles.statusText, { color: C.primary }]}>
              {status.toUpperCase()}
            </Text>
          </View>
        </View>
      )}

      {/* Description */}
      <Text
        style={[styles.cardDesc, { color: C.muted }]}
        numberOfLines={2}
      >
        {item.description || 'No description provided.'}
      </Text>

      {/* Meta row */}
      <View style={styles.metaRow}>
        <View style={styles.metaItem}>
          <Ionicons name="location-outline" size={12} color={C.muted} />
          <Text style={[styles.metaText, { color: C.muted }]} numberOfLines={1}>
            {item.location || 'Location TBD'}
          </Text>
        </View>
        {!!item.distance && (
          <>
            <View style={[styles.metaDot, { backgroundColor: C.border }]} />
            <Text style={[styles.metaText, { color: C.muted }]} numberOfLines={1}>
              {item.distance}
            </Text>
          </>
        )}
      </View>

      {/* Skills */}
      {skills.length > 0 && (
        <View style={styles.skillRow}>
          {skills.slice(0, 2).map((s) => (
            <View
              key={s}
              style={[
                styles.skillChip,
                { backgroundColor: C.surfaceAlt, borderColor: C.border },
              ]}
            >
              <Text style={[styles.skillText, { color: C.muted }]}>{s}</Text>
            </View>
          ))}
          {skills.length > 2 && (
            <View
              style={[
                styles.skillChip,
                { backgroundColor: 'transparent', borderColor: C.border },
              ]}
            >
              <Text style={[styles.skillText, { color: C.muted }]}>
                +{skills.length - 2}
              </Text>
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}

function withAlpha(hex, alpha) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  /* Toolbar */
  toolbar: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 12,
  },
  segmented: {
    flexDirection: 'row',
    gap: 4,
  },
  segment: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: -0.1,
  },

  /* List */
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
  },
  listHead: {
    marginBottom: 10,
  },
  listHeadTitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
  },

  /* Job card */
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  cardTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.3,
    lineHeight: 20,
  },
  budgetBlock: {
    alignItems: 'flex-end',
    gap: 2,
  },
  budgetValue: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  budgetLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  statusRow: {
    flexDirection: 'row',
    marginTop: 8,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statusText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  cardDesc: {
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 10,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  metaDot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    marginHorizontal: 2,
  },
  metaText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  skillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
  },
  skillChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  skillText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.1,
  },

  /* Center states (loading / error) */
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
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    marginTop: 10,
  },
  emptyBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
});