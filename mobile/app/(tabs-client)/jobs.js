import React, { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, FlatList,
  ActivityIndicator, RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAsync } from '../../src/hooks/useAsync';
import { API } from '../../src/lib/api';
import { StatusPill } from '../../src/components/ui';

const FILTERS = [
  { key: 'all',         label: 'All' },
  { key: 'open',        label: 'Open' },
  { key: 'in_progress', label: 'Active' },
  { key: 'completed',   label: 'Done' },
];

const STATUS_TONE = {
  open: 'info',
  quoted: 'warning',
  in_progress: 'info',
  active: 'info',
  completed: 'success',
  cancelled: 'danger',
  disputed: 'danger',
};

export default function Jobs() {
  const r = useRouter();
  const { colors: C, radius } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState('all');

  const fetchJobs = useCallback(
    () => API.jobs.list().then((x) => x.data || []),
    [],
  );
  const { data, loading, refreshing, error, refresh, reload } =
    useAsync(fetchJobs, []);

  const items = useMemo(() => {
    const list = data || [];
    if (filter === 'all') return list;
    return list.filter(
      (x) => String(x.status || 'open').toLowerCase() === filter,
    );
  }, [data, filter]);

  const renderItem = useCallback(
    ({ item }) => {
      const tone = STATUS_TONE[String(item.status || 'open').toLowerCase()] || 'info';
      const statusLabel = String(item.status || 'open');
      return (
        <Pressable
          onPress={() => r.push(`/job/${item.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`${item.title || 'Job'}, ${statusLabel}`}
          style={({ pressed }) => [
            styles.card,
            {
              backgroundColor: C.surface,
              borderColor: C.border,
              borderRadius: radius.xl,
              opacity: pressed ? 0.92 : 1,
              transform: [{ scale: pressed ? 0.995 : 1 }],
            },
          ]}
        >
          <View style={styles.cardHead}>
            <Text
              style={[styles.cardTitle, { color: C.text }]}
              numberOfLines={1}
            >
              {item.title || 'Untitled job'}
            </Text>
            <StatusPill tone={tone} label={statusLabel.replace('_', ' ')} />
          </View>

          <Text
            style={[styles.cardDesc, { color: C.muted }]}
            numberOfLines={2}
          >
            {item.description || 'No description provided.'}
          </Text>

          <View style={styles.meta}>
            <MetaItem icon="location-outline" text={item.location || 'Location TBD'} C={C} />
            {!!item.budget && (
              <MetaItem icon="cash-outline" text={`${item.budget}`} C={C} />
            )}
            {!!item.quote_count && (
              <MetaItem
                icon="chatbubbles-outline"
                text={`${item.quote_count} quotes`}
                C={C}
              />
            )}
          </View>
        </Pressable>
      );
    },
    [r, C, radius],
  );

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Jobs" subtitle="Requests & active work" />

      {/* Filters */}
      <View style={styles.filtersWrap}>
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <Pressable
              key={f.key}
              onPress={() => setFilter(f.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[
                styles.filter,
                {
                  backgroundColor: active ? C.primary : C.surface,
                  borderColor: active ? C.primary : C.border,
                  borderRadius: radius.pill,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  { color: active ? C.inverse : C.muted },
                ]}
              >
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading && !refreshing ? (
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
          <Text style={[styles.centerText, { color: C.muted }]}>
            Loading jobs…
          </Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={28} color={C.muted} />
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
            { paddingBottom: insets.bottom + 40 },
          ]}
          showsVerticalScrollIndicator={false}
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
                <Ionicons name="briefcase-outline" size={26} color={C.muted} />
              </View>
              <Text style={[styles.emptyTitle, { color: C.text }]}>
                {filter === 'all' ? 'No jobs yet' : `No ${filter} jobs`}
              </Text>
              <Text style={[styles.emptySub, { color: C.muted }]}>
                {filter === 'all'
                  ? 'Post your first job to see it here.'
                  : 'Try a different filter.'}
              </Text>
              {filter === 'all' && (
                <Pressable
                  onPress={() => r.push('/job/post')}
                  style={({ pressed }) => [
                    styles.emptyCta,
                    {
                      backgroundColor: C.primary,
                      borderRadius: radius.md,
                      opacity: pressed ? 0.9 : 1,
                    },
                  ]}
                >
                  <Ionicons name="add" size={15} color={C.inverse} />
                  <Text style={[styles.emptyCtaText, { color: C.inverse }]}>
                    Post a job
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

function MetaItem({ icon, text, C }) {
  return (
    <View style={styles.metaItem}>
      <Ionicons name={icon} size={12} color={C.muted} />
      <Text style={[styles.metaText, { color: C.muted }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  filtersWrap: {
    flexDirection: 'row', gap: 8,
    paddingHorizontal: 20, paddingTop: 4, paddingBottom: 14,
  },
  filter: {
    paddingHorizontal: 12, paddingVertical: 7,
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },

  listContent: { paddingHorizontal: 20, paddingTop: 4 },

  card: {
    padding: 14,
    marginBottom: 10,
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  cardDesc: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 6,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '60%',
  },
  metaText: { fontSize: 11, fontWeight: '600' },

  center: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    gap: 10, padding: 40,
  },
  centerText: { fontSize: 12.5, fontWeight: '600', textAlign: 'center' },
  retryBtn: {
    paddingHorizontal: 16, paddingVertical: 9,
    borderWidth: StyleSheet.hairlineWidth, marginTop: 4,
  },
  retryText: { fontSize: 12.5, fontWeight: '700' },

  empty: { alignItems: 'center', gap: 8, paddingVertical: 40 },
  emptyIcon: {
    width: 60, height: 60,
    alignItems: 'center', justifyContent: 'center', marginBottom: 4,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  emptySub: {
    fontSize: 12, textAlign: 'center',
    maxWidth: 240, lineHeight: 16,
  },
  emptyCta: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 9, marginTop: 8,
  },
  emptyCtaText: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },
});