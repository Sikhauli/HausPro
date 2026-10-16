import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ScrollView,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { withAlpha } from '../../src/lib/color';
import { typedApi, SupportTicketMessage } from '../../src/core/api/client';
import { queryKeys } from '../../src/core/api/queryKeys';

const PRIORITY_TONE = {
  LOW: 'info',
  NORMAL: 'info',
  HIGH: 'warning',
  URGENT: 'danger',
};

const STATUS_META = {
  OPEN: { tone: 'primary', label: 'Open' },
  IN_PROGRESS: { tone: 'primary', label: 'In progress' },
  WAITING_ON_USER: { tone: 'warning', label: 'Waiting on you' },
  WAITING_ON_AGENT: { tone: 'info', label: 'Waiting on support' },
  RESOLVED: { tone: 'success', label: 'Resolved' },
  CLOSED: { tone: 'muted', label: 'Closed' },
};

const QUICK_REPLIES = [
  "I've attached the info you asked for.",
  "Still working on this — will update soon.",
  "That solved it, thanks!",
];

export default function SupportTicketDetail() {
  const { id } = useLocalSearchParams();
  const ticketId = Array.isArray(id) ? id[0] : id;

  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();

  const [body, setBody] = useState('');
  const listRef = useRef(null);

  const q = useQuery({
    queryKey: queryKeys.supportTicket(ticketId),
    queryFn: () => typedApi.support.get(ticketId),
    enabled: !!ticketId,
    refetchInterval: 15000,
  });

  const reply = useMutation({
    mutationFn: () => typedApi.support.reply(ticketId, body.trim()),
    onSuccess: async () => {
      setBody('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.supportTicket(ticketId) }),
        qc.invalidateQueries({ queryKey: queryKeys.supportTickets }),
        qc.invalidateQueries({ queryKey: ['admin', 'support'] }),
      ]);
    },
    onError: (e) =>
      Alert.alert('Reply not sent', e?.message || 'Please try again.'),
  });

  const ticket = q.data;
  const closed = ticket?.status === 'CLOSED' || ticket?.status === 'RESOLVED';
  const messages = useMemo(() => ticket?.messages ?? [], [ticket?.messages]);

  // Interleave day separators into the message list
  const threadItems = useMemo(() => {
    if (messages.length === 0) return [];
    const items = [];
    let lastDay = null;
    for (const m of messages) {
      const day = new Date(m.createdAt).toDateString();
      if (day !== lastDay) {
        items.push({ type: 'separator', id: `sep-${day}`, date: m.createdAt });
        lastDay = day;
      }
      items.push({ type: 'message', id: m.id, message: m });
    }
    return items;
  }, [messages]);

  const send = useCallback(() => {
    if (!body.trim() || reply.isPending) return;
    reply.mutate();
  }, [body, reply]);

  const statusMeta = STATUS_META[ticket?.status] ?? { tone: 'info', label: ticket?.status || 'Ticket' };
  const statusTone = {
    primary: C.primary,
    info: C.info,
    warning: C.warning,
    success: C.success,
    danger: C.danger,
    muted: C.muted,
  }[statusMeta.tone];

  const renderItem = useCallback(
    ({ item }) => {
      if (item.type === 'separator') {
        return <DaySeparator C={C} date={item.date} />;
      }
      const m = item.message;
      const mine = m.authorId === ticket?.requesterId;
      return <MessageBubble C={C} radius={radius} mine={mine} message={m} />;
    },
    [C, radius, ticket?.requesterId],
  );

  /* ── Loading ── */
  if (q.isLoading && !q.data) {
    return (
      <View style={[styles.root, { backgroundColor: C.bg }]}>
        <AppHeader title="Support conversation" subtitle="TICKET" showBack />
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
          <Text style={[styles.centerText, { color: C.muted }]}>
            Loading conversation…
          </Text>
        </View>
      </View>
    );
  }

  /* ── Error ── */
  if (q.isError || !ticket) {
    return (
      <View style={[styles.root, { backgroundColor: C.bg }]}>
        <AppHeader title="Support conversation" subtitle="TICKET" showBack />
        <View style={styles.center}>
          <View style={[styles.centerIcon, { backgroundColor: C.surfaceAlt }]}>
            <Ionicons name="cloud-offline-outline" size={26} color={C.muted} />
          </View>
          <Text style={[styles.centerTitle, { color: C.text }]}>
            Couldn’t load this ticket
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
            <Text style={[styles.retryText, { color: C.primary }]}>Try again</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader
        title="Support conversation"
        subtitle={statusMeta.label.toUpperCase()}
        showBack
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={insets.top + 44}
        style={{ flex: 1 }}
      >
        {/* ── Ticket header ── */}
        <View
          style={[
            styles.ticketHeader,
            {
              backgroundColor: C.surface,
              borderBottomColor: C.border,
            },
          ]}
        >
          <View style={styles.ticketTop}>
            <Text style={[styles.ticketSubject, { color: C.text }]} numberOfLines={2}>
              {ticket.subject}
            </Text>
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: withAlpha(statusTone, isDark ? 0.18 : 0.10),
                  borderColor: withAlpha(statusTone, 0.30),
                },
              ]}
            >
              <View style={[styles.statusDot, { backgroundColor: statusTone }]} />
              <Text style={[styles.statusText, { color: statusTone }]}>
                {statusMeta.label.toUpperCase()}
              </Text>
            </View>
          </View>

          <View style={styles.ticketMeta}>
            <MetaItem C={C} icon="pricetag-outline" text={ticket.category} />
            <MetaDot C={C} />
            <MetaItem C={C} icon="flag-outline" text={`${ticket.priority} priority`} />
            <MetaDot C={C} />
            <MetaItem
              C={C}
              icon="chatbubble-outline"
              text={`${messages.length} ${messages.length === 1 ? 'message' : 'messages'}`}
            />
          </View>

          <MetaItem
            C={C}
            icon="time-outline"
            text={`Opened ${relativeTime(ticket.createdAt)}`}
            style={{ marginTop: 6 }}
          />
        </View>

        {/* ── Message thread ── */}
        {messages.length === 0 ? (
          <EmptyThread C={C} />
        ) : (
          <FlatList
            ref={listRef}
            data={threadItems}
            keyExtractor={(it) => it.id}
            renderItem={renderItem}
            contentContainerStyle={[
              styles.threadContent,
              { paddingBottom: 16 },
            ]}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() =>
              listRef.current?.scrollToEnd?.({ animated: false })
            }
          />
        )}

        {/* ── Composer ── */}
        {closed ? (
          <ClosedBanner C={C} radius={radius} insets={insets} />
        ) : (
          <View
            style={[
              styles.composer,
              {
                backgroundColor: C.surface,
                borderTopColor: C.border,
                paddingBottom: insets.bottom + 10,
              },
            ]}
          >
            {/* Quick replies */}
            {body.length === 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickRow}
              >
                {QUICK_REPLIES.map((qr) => (
                  <Pressable
                    key={qr}
                    onPress={() => setBody(qr)}
                    style={({ pressed }) => [
                      styles.quickChip,
                      {
                        backgroundColor: C.surfaceAlt,
                        borderColor: C.border,
                        borderRadius: radius.pill,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.quickText, { color: C.text }]} numberOfLines={1}>
                      {qr}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}

            {/* Input row */}
            <View style={styles.composerRow}>
              <TextInput
                value={body}
                onChangeText={setBody}
                maxLength={4000}
                multiline
                placeholder="Write a reply…"
                placeholderTextColor={C.muted}
                style={[
                  styles.input,
                  {
                    color: C.text,
                    backgroundColor: C.surfaceAlt,
                    borderColor: C.border,
                    borderRadius: radius.lg,
                  },
                ]}
              />
              <Pressable
                disabled={!body.trim() || reply.isPending}
                onPress={send}
                accessibilityRole="button"
                accessibilityLabel="Send reply"
                style={({ pressed }) => [
                  styles.sendBtn,
                  {
                    backgroundColor: C.primary,
                    opacity: !body.trim() || reply.isPending ? 0.4 : pressed ? 0.85 : 1,
                  },
                ]}
              >
                {reply.isPending ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Ionicons name="arrow-up" size={18} color="#fff" />
                )}
              </Pressable>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

/* ── Message bubble ── */
function MessageBubble({ C, radius, mine, message }) {
  return (
    <View style={[styles.bubbleRow, mine && styles.bubbleRowMine]}>
      {!mine && (
        <View
          style={[
            styles.avatar,
            { backgroundColor: withAlpha(C.primary, 0.12) },
          ]}
        >
          <Ionicons name="shield-checkmark" size={13} color={C.primary} />
        </View>
      )}
      <View style={[styles.bubbleCol, mine && { alignItems: 'flex-end' }]}>
        <View style={[styles.senderRow, mine && { flexDirection: 'row-reverse' }]}>
          <Text style={[styles.senderName, { color: C.muted }]}>
            {mine ? 'You' : 'Haus Support'}
          </Text>
          <Text style={[styles.senderTime, { color: C.muted }]}>
            {relativeTime(message.createdAt)}
          </Text>
        </View>
        <View
          style={[
            styles.bubble,
            {
              backgroundColor: mine
                ? withAlpha(C.primary, 0.12)
                : C.surface,
              borderColor: mine
                ? withAlpha(C.primary, 0.22)
                : C.border,
              borderRadius: radius.lg,
              borderTopRightRadius: mine ? radius.sm : radius.lg,
              borderTopLeftRadius: mine ? radius.lg : radius.sm,
            },
          ]}
        >
          <Text style={[styles.bubbleBody, { color: C.text }]}>
            {message.body}
          </Text>
        </View>
      </View>
    </View>
  );
}

/* ── Day separator ── */
function DaySeparator({ C, date }) {
  return (
    <View style={styles.sepRow}>
      <View style={[styles.sepLine, { backgroundColor: C.border }]} />
      <View
        style={[
          styles.sepPill,
          { backgroundColor: C.surfaceAlt, borderColor: C.border },
        ]}
      >
        <Text style={[styles.sepText, { color: C.muted }]}>
          {dayLabel(date).toUpperCase()}
        </Text>
      </View>
      <View style={[styles.sepLine, { backgroundColor: C.border }]} />
    </View>
  );
}

/* ── Meta helpers ── */
function MetaItem({ C, icon, text, style }) {
  return (
    <View style={[styles.metaItem, style]}>
      <Ionicons name={icon} size={11} color={C.muted} />
      <Text style={[styles.metaText, { color: C.muted }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

function MetaDot({ C }) {
  return <View style={[styles.metaDot, { backgroundColor: C.border }]} />;
}

/* ── Empty thread ── */
function EmptyThread({ C }) {
  return (
    <View style={styles.emptyThread}>
      <View style={[styles.emptyIcon, { backgroundColor: C.surfaceAlt }]}>
        <Ionicons name="chatbox-ellipses-outline" size={26} color={C.muted} />
      </View>
      <Text style={[styles.emptyTitle, { color: C.text }]}>
        No messages yet
      </Text>
      <Text style={[styles.emptySub, { color: C.muted }]}>
        Support will reply to this ticket shortly. You’ll be notified when they do.
      </Text>
    </View>
  );
}

/* ── Closed banner ── */
function ClosedBanner({ C, radius, insets }) {
  return (
    <View
      style={[
        styles.closedBar,
        {
          backgroundColor: C.surface,
          borderTopColor: C.border,
          paddingBottom: insets.bottom + 14,
        },
      ]}
    >
      <View style={[styles.closedIcon, { backgroundColor: C.surfaceAlt }]}>
        <Ionicons name="lock-closed-outline" size={14} color={C.muted} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.closedTitle, { color: C.text }]}>
          This ticket is closed
        </Text>
        <Text style={[styles.closedSub, { color: C.muted }]}>
          Create a new ticket if you need further help.
        </Text>
      </View>
    </View>
  );
}

/* ── Time formatting ── */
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
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function dayLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  if (sameDay(d, today)) return 'Today';
  if (sameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  /* Ticket header */
  ticketHeader: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  ticketTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  ticketSubject: {
    flex: 1,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.4,
    lineHeight: 22,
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
  statusText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  ticketMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 11, fontWeight: '600' },
  metaDot: { width: 3, height: 3, borderRadius: 2 },

  /* Thread */
  threadContent: { paddingHorizontal: 16, paddingTop: 16, gap: 8 },

  /* Bubble */
  bubbleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    maxWidth: '88%',
  },
  bubbleRowMine: {
    alignSelf: 'flex-end',
    flexDirection: 'row-reverse',
  },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  bubbleCol: { flex: 1, gap: 4 },
  senderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 2,
  },
  senderName: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  senderTime: {
    fontSize: 10,
    fontWeight: '600',
  },
  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bubbleBody: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
  },

  /* Day separator */
  sepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 14,
  },
  sepLine: { flex: 1, height: StyleSheet.hairlineWidth },
  sepPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sepText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1,
  },

  /* Composer */
  composer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  quickRow: {
    gap: 6,
    paddingRight: 12,
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 240,
  },
  quickText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 11,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 19,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Closed bar */
  closedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  closedIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closedTitle: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  closedSub: {
    fontSize: 11.5,
    lineHeight: 15.5,
    fontWeight: '500',
  },

  /* Empty thread */
  emptyThread: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 40,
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
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 6,
  },
  retryText: { fontSize: 12.5, fontWeight: '700' },
});