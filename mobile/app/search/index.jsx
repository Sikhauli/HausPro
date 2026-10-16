import React, { useCallback, useMemo, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';

import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { withAlpha } from '../../src/lib/color';
import { apiFetch } from '../../src/lib/httpClient';
import { formatMoney } from '../../src/lib/format';

const DEBOUNCE_MS = 350;
const MIN_QUERY = 2;

export default function SearchScreen() {
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [focused, setFocused] = useState(false);

  // Debounce the query
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [q]);

  const enabled = debounced.length >= MIN_QUERY;

  const query = useQuery({
    queryKey: ['search', debounced],
    enabled,
    queryFn: () =>
      apiFetch(`/jobs?search=${encodeURIComponent(debounced)}`).then((response) => response?.data),
    staleTime: 60_000,
  });

  const results = useMemo(() => {
    const d = query.data;
    const list = d?.items ?? d ?? [];
    return Array.isArray(list) ? list : [];
  }, [query.data]);

  const clear = useCallback(() => {
    setQ('');
    setDebounced('');
  }, []);

  const renderItem = useCallback(
    ({ item }) => (
      <ResultRow
        item={item}
        C={C}
        radius={radius}
        isDark={isDark}
        onPress={() => router.push(`/job/${item.id}`)}
      />
    ),
    [C, radius, isDark, router],
  );

  const showIntro = !enabled && q.length > 0 && q.trim().length < MIN_QUERY;
  const showIdle = q.length === 0;
  const showLoading = enabled && query.isLoading;
  const showError = enabled && query.isError;
  const showEmpty = enabled && !query.isLoading && !query.isError && results.length === 0;
  const showResults = enabled && !query.isLoading && !query.isError && results.length > 0;

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Search" subtitle="FIND JOBS" showBack />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        {/* ── Sticky search field ── */}
        <View
          style={[
            styles.searchBarWrap,
            { backgroundColor: C.bg, borderBottomColor: C.border },
          ]}
        >
          <View
            style={[
              styles.searchField,
              {
                backgroundColor: C.surface,
                borderColor: focused ? C.primary : C.border,
                borderRadius: radius.md,
              },
            ]}
          >
            <Ionicons
              name="search"
              size={16}
              color={focused ? C.primary : C.muted}
            />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search jobs by title, location…"
              placeholderTextColor={C.muted}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              style={[styles.input, { color: C.text }]}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
            />
            {q.length > 0 && (
              <Pressable
                onPress={clear}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close-circle" size={16} color={C.muted} />
              </Pressable>
            )}
          </View>
        </View>

        {/* ── Results area ── */}
        {showIdle && <IdleState C={C} />}
        {showIntro && <QueryTooShort C={C} />}
        {showLoading && <LoadingState C={C} />}
        {showError && (
          <ErrorState C={C} radius={radius} onRetry={() => query.refetch()} />
        )}
        {showEmpty && <EmptyState C={C} query={debounced} />}
        {showResults && (
          <FlatList
            data={results}
            keyExtractor={(x) => String(x.id)}
            renderItem={renderItem}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: insets.bottom + 60 },
            ]}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <View style={styles.listHead}>
                <Text style={[styles.listHeadText, { color: C.muted }]}>
                  {results.length} {results.length === 1 ? 'RESULT' : 'RESULTS'} · “
                  {debounced}”
                </Text>
              </View>
            }
          />
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

/* ── Result row ── */
function ResultRow({ item, C, radius, isDark, onPress }) {
  const budget =
    item.budgetCents != null
      ? formatMoney(item.budgetCents / 100)
      : item.budget != null
      ? formatMoney(item.budget)
      : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={item.title}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: C.surface,
          borderColor: C.border,
          borderRadius: radius.lg,
          opacity: pressed ? 0.92 : 1,
          transform: [{ scale: pressed ? 0.995 : 1 }],
        },
      ]}
    >
      <View style={{ flex: 1, gap: 6 }}>
        <Text
          style={[styles.rowTitle, { color: C.text }]}
          numberOfLines={2}
        >
          {item.title || 'Untitled job'}
        </Text>

        <View style={styles.rowMeta}>
          <View style={styles.metaItem}>
            <Ionicons name="location-outline" size={11} color={C.muted} />
            <Text style={[styles.metaText, { color: C.muted }]} numberOfLines={1}>
              {item.location || 'Location not specified'}
            </Text>
          </View>

          {!!budget && (
            <>
              <View style={[styles.metaDot, { backgroundColor: C.border }]} />
              <View style={styles.metaItem}>
                <Ionicons name="cash-outline" size={11} color={C.muted} />
                <Text style={[styles.metaText, { color: C.text, fontWeight: '800' }]}>
                  {budget}
                </Text>
              </View>
            </>
          )}
        </View>
      </View>

      <Ionicons name="chevron-forward" size={16} color={C.muted} />
    </Pressable>
  );
}

/* ── States ── */
function IdleState({ C }) {
  return (
    <View style={styles.center}>
      <View style={[styles.centerIcon, { backgroundColor: C.surfaceAlt }]}>
        <Ionicons name="search-outline" size={26} color={C.muted} />
      </View>
      <Text style={[styles.centerTitle, { color: C.text }]}>
        Search for jobs
      </Text>
      <Text style={[styles.centerSub, { color: C.muted }]}>
        Type a job title, skill, or location to find open requests.
      </Text>
    </View>
  );
}

function QueryTooShort({ C }) {
  return (
    <View style={styles.center}>
      <Text style={[styles.centerSub, { color: C.muted }]}>
        Type at least {MIN_QUERY} characters.
      </Text>
    </View>
  );
}

function LoadingState({ C }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={C.primary} />
      <Text style={[styles.centerSub, { color: C.muted }]}>
        Searching…
      </Text>
    </View>
  );
}

function ErrorState({ C, radius, onRetry }) {
  return (
    <View style={styles.center}>
      <View style={[styles.centerIcon, { backgroundColor: C.surfaceAlt }]}>
        <Ionicons name="cloud-offline-outline" size={26} color={C.muted} />
      </View>
      <Text style={[styles.centerTitle, { color: C.text }]}>
        Couldn’t run the search
      </Text>
      <Text style={[styles.centerSub, { color: C.muted }]}>
        Check your connection and try again.
      </Text>
      <Pressable
        onPress={onRetry}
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
        <Text style={[styles.retryText, { color: C.primary }]}>Try again</Text>
      </Pressable>
    </View>
  );
}

function EmptyState({ C, query }) {
  return (
    <View style={styles.center}>
      <View style={[styles.centerIcon, { backgroundColor: C.surfaceAlt }]}>
        <Ionicons name="funnel-outline" size={26} color={C.muted} />
      </View>
      <Text style={[styles.centerTitle, { color: C.text }]}>
        No results for “{query}”
      </Text>
      <Text style={[styles.centerSub, { color: C.muted }]}>
        Try a shorter term or a different keyword.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  /* Search field */
  searchBarWrap: {
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    paddingVertical: 0,
  },

  /* List */
  listContent: { paddingHorizontal: 20, paddingTop: 12 },
  listHead: { paddingBottom: 10 },
  listHeadText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },

  /* Result row */
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 19,
  },
  rowMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  metaText: { fontSize: 11.5, fontWeight: '600' },
  metaDot: { width: 3, height: 3, borderRadius: 2 },

  /* Center states */
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 40,
    paddingBottom: 60,
  },
  centerIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  centerTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  centerSub: {
    fontSize: 12.5,
    fontWeight: '500',
    textAlign: 'center',
    maxWidth: 300,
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
});