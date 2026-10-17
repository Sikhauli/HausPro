import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable,
  ActivityIndicator, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppHeader from '../../src/components/AppHeader';
import { Button, StatusPill } from '../../src/components/ui';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { withAlpha } from '../../src/lib/color';
import { queue } from '../../src/lib/queue';
import { useAuth } from '../../src/providers/AuthProvider';
import { useNetwork } from '../../src/providers/NetworkProvider';
import { syncPendingQueue } from '../../src/lib/queueSync';

export default function Queue() {
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { online } = useNetwork();
  const currentUserIdRef = useRef(user?.id);
  currentUserIdRef.current = user?.id;

  const [items, setItems] = useState([]);
  const [unassignedCount, setUnassignedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const list = await queue.list();
      setUnassignedCount((list || []).filter((item) => !item.ownerId).length);
      setItems(user?.id ? (list || []).filter((item) => item.ownerId === user.id) : []);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { refresh(); }, [refresh]);

  const syncNow = useCallback(async () => {
    if (!online || !user?.id || clearing) return;
    setClearing(true);
    try {
      await syncPendingQueue(user.id, { retryFailed: true, shouldContinue: () => currentUserIdRef.current === user.id });
      await refresh();
    } finally {
      setClearing(false);
    }
  }, [online, user?.id, clearing, refresh]);

  const discard = useCallback(async (id) => {
    await queue.remove(id);
    await refresh();
  }, [refresh]);

  const clearAll = useCallback(() => {
    if (!items.length) return;
    Alert.alert(
      'Clear sync queue?',
      `${items.length} pending ${items.length === 1 ? 'action' : 'actions'} will be discarded. This can’t be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            setClearing(true);
            try {
              if (user?.id) await queue.clearForOwner(user.id);
              await refresh();
            } finally {
              setClearing(false);
            }
          },
        },
      ],
    );
  }, [items.length, refresh, user?.id]);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Sync queue" subtitle="Pending actions" showBack />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 140 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Intro ── */}
        <View style={styles.intro}>
          <Text style={[styles.title, { color: C.text }]}>
            {items.length === 0
              ? 'All caught up'
              : `${items.length} pending ${items.length === 1 ? 'action' : 'actions'}`}
          </Text>
          <Text style={[styles.subtitle, { color: C.muted }]}>
            Job posts sync automatically when you’re online and signed into the same account. Older or unsupported actions may need to be discarded.
          </Text>
        </View>

        {/* ── Info strip ── */}
        <View
          style={[
            styles.info,
            {
              backgroundColor: withAlpha(C.info, 0.08),
              borderColor: withAlpha(C.info, 0.22),
              borderRadius: radius.md,
            },
          ]}
        >
          <Ionicons name="information-circle" size={15} color={C.info} />
          <Text style={[styles.infoText, { color: C.info }]}>
            Only actions saved by this account are shown. Supported job posts sync automatically; failed or older unassigned actions may need to be discarded.
          </Text>
        </View>

        {items.length > 0 && (
          <Button
            onPress={syncNow}
            loading={clearing}
            disabled={!online || !user?.id}
            variant="outline"
            icon="sync-outline"
            style={{ marginBottom: 16 }}
          >
            {online ? 'Sync now' : 'Connect to sync'}
          </Button>
        )}

        {unassignedCount > 0 && (
          <View style={[styles.info, { backgroundColor: withAlpha(C.warning, 0.08), borderColor: withAlpha(C.warning, 0.25), borderRadius: radius.md }]}>
            <Ionicons name="shield-checkmark-outline" size={15} color={C.warning} />
            <Text style={[styles.infoText, { color: C.warning }]}>
              {unassignedCount} older queued {unassignedCount === 1 ? 'action is' : 'actions are'} hidden because the original account cannot be verified. They will not be replayed automatically.
            </Text>
          </View>
        )}

        {/* ── Loading ── */}
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={C.primary} />
            <Text style={[styles.centerText, { color: C.muted }]}>
              Loading queue…
            </Text>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.empty}>
            <View
              style={[
                styles.emptyIcon,
                { backgroundColor: C.surfaceAlt, borderRadius: radius.lg },
              ]}
            >
              <Ionicons
                name="checkmark-done-outline"
                size={26}
                color={C.success}
              />
            </View>
            <Text style={[styles.emptyTitle, { color: C.text }]}>
              Queue is empty
            </Text>
            <Text style={[styles.emptySub, { color: C.muted }]}>
              Everything has been sent to the server.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10, marginTop: 4 }}>
            {items.map((item) => (
              <QueueRow
                key={item.id}
                item={item}
                C={C}
                radius={radius}
                isDark={isDark}
                onDiscard={() => discard(item.id)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {/* ── Sticky CTA (only when there’s something to clear) ── */}
      {items.length > 0 && (
        <View
          style={[
            styles.ctaBar,
            {
              backgroundColor: C.surface,
              borderTopColor: C.border,
              paddingBottom: insets.bottom + 14,
            },
          ]}
        >
          <Button
            variant="outline"
            onPress={clearAll}
            loading={clearing}
            icon="trash-outline"
            iconPosition="left"
            style={{
              borderColor: withAlpha(C.danger, 0.35),
            }}
          >
            <Text style={{ color: C.danger, fontSize: 12.5, fontWeight: '800', letterSpacing: 1.2 }}>
              CLEAR QUEUE
            </Text>
          </Button>
        </View>
      )}
    </View>
  );
}

/* ── Row ── */
function QueueRow({ item, C, radius, isDark, onDiscard }) {
  const createdAt = formatRelative(item.createdAt);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: C.surface,
          borderColor: C.border,
          borderRadius: radius.xl,
        },
      ]}
    >
      <View style={styles.cardHead}>
        <View
          style={[
            styles.cardIcon,
            {
              backgroundColor: withAlpha(C.warning, isDark ? 0.18 : 0.10),
              borderRadius: radius.md,
            },
          ]}
        >
          <Ionicons name="time-outline" size={16} color={C.warning} />
        </View>

        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[styles.scope, { color: C.text }]} numberOfLines={1}>
            {item.scope}
          </Text>
          <Text style={[styles.meta, { color: C.muted }]} numberOfLines={1}>
            Queued {createdAt}
          </Text>
        </View>

        <StatusPill tone={item.status === 'failed' ? 'danger' : 'warning'} label={item.status === 'failed' ? 'Failed' : 'Pending'} />
      </View>

      {!!item.lastError && (
        <Text style={{ color: item.status === 'failed' ? C.danger : C.muted, fontSize: 11.5, lineHeight: 16 }}>
          {item.lastError}
        </Text>
      )}

      {/* Payload preview */}
      {!!item.payload && (
        <View
          style={[
            styles.payload,
            {
              backgroundColor: C.surfaceAlt,
              borderColor: C.border,
              borderRadius: radius.md,
            },
          ]}
        >
          <Text
            style={[styles.payloadText, { color: C.muted }]}
            numberOfLines={3}
          >
            {JSON.stringify(item.payload)}
          </Text>
        </View>
      )}

      <Pressable
        onPress={onDiscard}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Discard queued action"
        style={({ pressed }) => [
          styles.discard,
          {
            borderColor: withAlpha(C.danger, 0.25),
            borderRadius: radius.md,
            opacity: pressed ? 0.7 : 1,
          },
        ]}
      >
        <Ionicons name="trash-outline" size={13} color={C.danger} />
        <Text style={[styles.discardText, { color: C.danger }]}>
          Discard
        </Text>
      </Pressable>
    </View>
  );
}

function formatRelative(iso) {
  if (!iso) return 'recently';
  try {
    const d = new Date(iso);
    const diffMin = Math.floor((Date.now() - d) / 60000);
    if (diffMin < 1) return 'just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return `${diffDay}d ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return 'recently';
  }
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 20 },

  intro: { gap: 6, marginBottom: 16 },
  title: {
    fontSize: 24, fontWeight: '800',
    letterSpacing: -0.6, lineHeight: 28,
  },
  subtitle: {
    fontSize: 12.5, fontWeight: '500',
    lineHeight: 17, maxWidth: 320,
  },

  info: {
    flexDirection: 'row', alignItems: 'flex-start',
    gap: 8, padding: 10, marginBottom: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  infoText: { flex: 1, fontSize: 11.5, lineHeight: 16, fontWeight: '600' },

  center: {
    alignItems: 'center', justifyContent: 'center',
    gap: 10, paddingVertical: 40,
  },
  centerText: { fontSize: 12.5, fontWeight: '600' },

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

  /* Card */
  card: {
    padding: 14, gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardIcon: {
    width: 36, height: 36,
    alignItems: 'center', justifyContent: 'center',
  },
  scope: {
    fontSize: 13.5, fontWeight: '800', letterSpacing: -0.2,
  },
  meta: { fontSize: 11, fontWeight: '600' },

  payload: {
    padding: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  payloadText: {
    fontSize: 10.5,
    fontFamily: 'monospace',
    lineHeight: 14,
  },

  discard: {
    alignSelf: 'flex-start',
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, paddingVertical: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  discardText: { fontSize: 11.5, fontWeight: '700' },

  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingTop: 14, paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});