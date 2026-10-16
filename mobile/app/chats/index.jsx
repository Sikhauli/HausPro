import React from 'react';
import {
  View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';

import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAuth } from '../../src/providers/AuthProvider';
import { typedApi } from '../../src/core/api/client';
import { queryKeys } from '../../src/core/api/queryKeys';
import { withAlpha } from '../../src/lib/color';

export default function ChatsScreen() {
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();

  // Scope cached conversations to the authenticated account. Without this,
  // React Query can briefly show a previous user's chat after an account switch.
  const q = useQuery({
    queryKey: [...queryKeys.chats, user?.id ?? 'signed-out'],
    queryFn: typedApi.chats.list,
    enabled: !!user?.id,
    refetchInterval: 10000,
    refetchOnWindowFocus: true,
  });

  const items = Array.isArray(q.data)
    ? q.data.filter((chat) =>
        typeof chat?.id === 'string' &&
        chat.id.length > 0 &&
        Array.isArray(chat.participants) &&
        chat.participants.some((participant) =>
          participant.userId === user?.id || participant.user?.id === user?.id
        )
      )
    : [];

  if (q.isLoading) {
    return (
      <View style={[styles.root, { backgroundColor: C.bg }]}>
        <AppHeader title="Messages" subtitle="Conversations" />
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
          <Text style={[styles.centerText, { color: C.muted }]}>
            Loading conversations…
          </Text>
        </View>
      </View>
    );
  }

  if (q.isError) {
    return (
      <View style={[styles.root, { backgroundColor: C.bg }]}>
        <AppHeader title="Messages" subtitle="Conversations" />
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={26} color={C.muted} />
          <Text style={[styles.centerText, { color: C.muted }]}>
            Couldn’t load conversations.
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
            <Text style={[styles.retryText, { color: C.primary }]}>
              Try again
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Messages" subtitle="Conversations" />

      <FlatList
        data={items}
        keyExtractor={(x) => String(x.id)}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: insets.bottom + 40 },
        ]}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => (
          <View
            style={[
              styles.separator,
              { backgroundColor: C.border, marginLeft: 62 },
            ]}
          />
        )}
        renderItem={({ item }) => (
          <ChatRow
            item={item}
            C={C}
            radius={radius}
            isDark={isDark}
            onPress={() => {
              if (item?.id) router.push({ pathname: '/chats/[id]', params: { id: String(item.id) } });
            }}
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View
              style={[
                styles.emptyIcon,
                { backgroundColor: C.surfaceAlt, borderRadius: radius.lg },
              ]}
            >
              <Ionicons
                name="chatbubbles-outline"
                size={26}
                color={C.muted}
              />
            </View>
            <Text style={[styles.emptyTitle, { color: C.text }]}>
              No conversations yet
            </Text>
            <Text style={[styles.emptySub, { color: C.muted }]}>
              Messages about jobs and quotes will appear here.
            </Text>
          </View>
        }
      />
    </View>
  );
}

function ChatRow({ item, C, radius, isDark, onPress }) {
  const last = item.messages?.[0];
  const unread = item.unreadCount || 0;
  const title = item.counterpart?.name || 'Conversation';
  const jobTitle = item.job?.title || 'Job conversation';
  const isPaused = item.canSend === false;
  const initial = (title[0] || 'C').toUpperCase();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${last?.body || 'No messages yet'}`}
      style={({ pressed }) => [
        styles.row,
        { opacity: pressed ? 0.7 : 1 },
      ]}
    >
      {/* Avatar */}
      <View
        style={[
          styles.avatar,
          {
            backgroundColor: withAlpha(C.primary, isDark ? 0.22 : 0.12),
            borderRadius: radius.md,
          },
        ]}
      >
        <Text style={[styles.avatarText, { color: C.primary }]}>
          {initial}
        </Text>
      </View>

      {/* Body */}
      <View style={{ flex: 1, gap: 3 }}>
        <View style={styles.rowHead}>
          <Text
            style={[styles.rowTitle, { color: C.text }]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {!!last?.createdAt && (
            <Text style={[styles.rowTime, { color: C.faint }]}>
              {formatRelative(last.createdAt)}
            </Text>
          )}
        </View>

        <Text style={[styles.jobTitle, { color: C.faint }]} numberOfLines={1}>{jobTitle}</Text>
        <View style={styles.rowSub}>
          <Text
            style={[styles.rowPreview, { color: C.muted }]}
            numberOfLines={1}
          >
            {isPaused ? (item.closedReason === 'DISPUTE' ? 'Messaging paused during dispute' : 'Chat closed') : (last?.body || 'No messages yet')}
          </Text>
          {unread > 0 && (
            <View
              style={[
                styles.badge,
                { backgroundColor: C.primary, borderRadius: radius.pill },
              ]}
            >
              <Text style={styles.badgeText}>
                {unread > 9 ? '9+' : unread}
              </Text>
            </View>
          )}
        </View>
      </View>

      <Ionicons name="chevron-forward" size={15} color={C.faint} />
    </Pressable>
  );
}

function formatRelative(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const now = new Date();
    const diffMs = now - d;
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'now';
    if (diffMin < 60) return `${diffMin}m`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return `${diffDay}d`;
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  listContent: { paddingTop: 4 },

  /* Row */
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  avatar: {
    width: 42, height: 42,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 16, fontWeight: '800' },

  rowHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  rowTime: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.2 },
  jobTitle: { fontSize: 10.5, fontWeight: '600' },

  rowSub: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowPreview: { flex: 1, fontSize: 12.5, fontWeight: '500' },

  badge: {
    minWidth: 18, height: 18, paddingHorizontal: 5,
    alignItems: 'center', justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },

  separator: { height: StyleSheet.hairlineWidth },

  /* Center / empty */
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

  empty: { alignItems: 'center', gap: 8, paddingVertical: 60, paddingHorizontal: 40 },
  emptyIcon: {
    width: 60, height: 60,
    alignItems: 'center', justifyContent: 'center', marginBottom: 4,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  emptySub: {
    fontSize: 12, textAlign: 'center',
    maxWidth: 260, lineHeight: 16,
  },
});