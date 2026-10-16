// import React, { useState, useRef, useEffect, useCallback } from 'react';
// import {
//   View, Text, StyleSheet, FlatList, Pressable,
//   TextInput, KeyboardAvoidingView, Platform, ActivityIndicator,
// } from 'react-native';
// import { useLocalSearchParams, useRouter } from 'expo-router';
// import { Ionicons } from '@expo/vector-icons';
// import { useSafeAreaInsets } from 'react-native-safe-area-context';
// import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

// import AppHeader from '../../src/components/AppHeader';
// import { useAppTheme } from '../../src/theme/ThemeProvider';
// import { useAuth } from '../../src/providers/AuthProvider';
// import { typedApi } from '../../src/core/api/client';
// import { queryKeys } from '../../src/core/api/queryKeys';

// export default function ChatScreen() {
  
//   const params = useLocalSearchParams();
//   const id = Array.isArray(params.id) ? params.id[0] : params.id;
//   const router = useRouter();
//   const { colors: C, radius } = useAppTheme();
//   const insets = useSafeAreaInsets();
//   const qc = useQueryClient();
//   const { user } = useAuth();

//   const [body, setBody] = useState('');
//   const [focused, setFocused] = useState(false);
//   const listRef = useRef(null);

//   // Scope private chat data to the signed-in account to prevent stale data
//   // from another session from being reused after switching accounts.
//   const chatQ = useQuery({ queryKey: ['chat', user?.id ?? 'signed-out', id], queryFn: () => typedApi.chats.get(String(id)), enabled: !!user?.id && !!id, refetchInterval: 5000, refetchOnWindowFocus: true });

//   const q = useQuery({
//     queryKey: ['chats', user?.id ?? 'signed-out', id, 'messages'],
//     queryFn: () => typedApi.chats.messages(String(id)),
//     enabled: !!user?.id && !!id,
//     refetchInterval: 5000,
//     refetchOnWindowFocus: true,
//   });

//   const send = useMutation({
//     mutationFn: (payload) => typedApi.chats.send(String(id), payload),
//     onSuccess: () => {
//       setBody('');
//       qc.invalidateQueries({ queryKey: ['chats', user?.id ?? 'signed-out', id, 'messages'] });
//       qc.invalidateQueries({ queryKey: queryKeys.chats });
//     },
//   });

//   useEffect(() => {
//     if (id && user?.id) typedApi.chats.read(String(id)).then(() => qc.invalidateQueries({ queryKey: queryKeys.chats })).catch(() => {});
//   }, [id, qc, user?.id]);

//   const messages = q.data?.items || [];
//   const chatCanSend = q.data?.canSend === true;
//   const closedReason = q.data?.closedReason;
//   const canSend = chatCanSend && body.trim().length > 0 && !send.isPending;

//   const onSend = useCallback(() => {
//     if (!canSend) return;
//     send.mutate(body.trim());
//   }, [canSend, body, send]);

//   // Scroll to bottom on new data
//   useEffect(() => {
//     if (messages.length) {
//       const timer = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
//       return () => clearTimeout(timer);
//     }
//   }, [messages.length]);

//   const renderItem = useCallback(
//     ({ item }) => {
//       const mine =
//         item.senderId === user?.id ||
//         item.sender_id === user?.id ||
//         item.mine === true;

//       return <MessageBubble item={item} mine={mine} C={C} radius={radius} />;
//     },
//     [C, radius, user?.id],
//   );

//   return (
//     <KeyboardAvoidingView
//       behavior={Platform.OS === 'ios' ? 'padding' : undefined}
//       style={[styles.root, { backgroundColor: C.bg }]}
//       keyboardVerticalOffset={0}
//     >
//       <AppHeader title={chatQ.data?.counterpart?.name || 'Conversation'} subtitle={chatQ.data?.job?.title || 'Messages'} showBack />

//       {/* ── Messages ── */}
//       {q.isLoading ? (
//         <View style={styles.center}>
//           <ActivityIndicator color={C.primary} />
//           <Text style={[styles.centerText, { color: C.muted }]}>
//             Loading messages…
//           </Text>
//         </View>
//       ) : q.isError ? (
//         <View style={styles.center}>
//           <Ionicons name="cloud-offline-outline" size={26} color={C.muted} />
//           <Text style={[styles.centerText, { color: C.muted }]}>
//             {q.error?.status === 403
//               ? 'This conversation is not available to your account. Return to Messages and choose one of your conversations.'
//               : 'This conversation could not be loaded. It may have been deleted because the job completed or closed.'
//             }
//           </Text>
//           <Pressable
//             onPress={() => q.refetch()}
//             style={({ pressed }) => [
//               styles.retryBtn,
//               {
//                 borderColor: C.border,
//                 borderRadius: radius.md,
//                 opacity: pressed ? 0.85 : 1,
//               },
//             ]}
//           >
//             <Text style={[styles.retryText, { color: C.primary }]}>
//               Try again
//             </Text>
//           </Pressable>
//           {(q.error?.status === 403) && (
//             <Pressable
//               onPress={() => router.replace('/chats')}
//               style={({ pressed }) => [
//                 styles.retryBtn,
//                 {
//                   borderColor: C.border,
//                   borderRadius: radius.md,
//                   opacity: pressed ? 0.85 : 1,
//                 },
//               ]}
//             >
//               <Text style={[styles.retryText, { color: C.primary }]}>Back to Messages</Text>
//             </Pressable>
//           )}
//         </View>
//       ) : (
//         <FlatList
//           ref={listRef}
//           data={messages}
//           keyExtractor={(x) => String(x.id)}
//           contentContainerStyle={[
//             styles.listContent,
//             { paddingBottom: 12 },
//           ]}
//           showsVerticalScrollIndicator={false}
//           renderItem={renderItem}
//           ListEmptyComponent={
//             <View style={styles.center}>
//               <Ionicons
//                 name="chatbubble-ellipses-outline"
//                 size={26}
//                 color={C.muted}
//               />
//               <Text style={[styles.centerText, { color: C.muted }]}>
//                 Say hello to get started.
//               </Text>
//             </View>
//           }
//         />
//       )}

//       {/* ── Composer ── */}
//       {q.isLoading || q.isError ? null : q.data && !chatCanSend ? (
//         <View style={[styles.closedNotice, { backgroundColor: C.surface, borderTopColor: C.border, paddingBottom: Math.max(insets.bottom, 12) }]}>
//           <Ionicons name={closedReason === 'DISPUTE' ? 'alert-circle-outline' : 'lock-closed-outline'} size={18} color={closedReason === 'DISPUTE' ? C.warning : C.muted} />
//           <Text style={[styles.closedText, { color: C.muted }]}>{closedReason === 'DISPUTE' ? 'Messaging is paused while this job is under dispute. You can still review previous messages.' : 'This conversation is closed because the job is no longer active.'}</Text>
//         </View>
//       ) : (
//       <View
//         style={[
//           styles.composer,
//           {
//             backgroundColor: C.surface,
//             borderTopColor: C.border,
//             paddingBottom: Math.max(insets.bottom, 12),
//           },
//         ]}
//       >
//         <View
//           style={[
//             styles.inputWrap,
//             {
//               backgroundColor: C.surfaceAlt,
//               borderColor: focused ? C.primary : C.border,
//               borderWidth: focused ? 1.5 : StyleSheet.hairlineWidth,
//               borderRadius: radius.lg,
//             },
//           ]}
//         >
//           <TextInput
//             value={body}
//             onChangeText={setBody}
//             placeholder="Message"
//             placeholderTextColor={C.faint}
//             selectionColor={C.primary}
//             multiline
//             editable={chatCanSend && !send.isPending}
//             maxLength={4000}
//             onFocus={() => setFocused(true)}
//             onBlur={() => setFocused(false)}
//             style={[styles.input, { color: C.text }]}
//           />
//         </View>

//         <Pressable
//           onPress={onSend}
//           disabled={!canSend}
//           accessibilityRole="button"
//           accessibilityLabel="Send message"
//           accessibilityState={{ disabled: !canSend, busy: send.isPending }}
//           style={({ pressed }) => [
//             styles.sendBtn,
//             {
//               backgroundColor: canSend ? C.primary : C.surfaceAlt,
//               borderRadius: radius.lg,
//               opacity: pressed && canSend ? 0.85 : 1,
//               transform: [{ scale: pressed && canSend ? 0.96 : 1 }],
//             },
//           ]}
//         >
//           {send.isPending ? (
//             <ActivityIndicator size="small" color={C.inverse} />
//           ) : (
//             <Ionicons
//               name="arrow-up"
//               size={18}
//               color={canSend ? C.inverse : C.faint}
//             />
//           )}
//         </Pressable>
//       </View>
//       )}
//       {send.isError && chatCanSend && <Text style={[styles.sendError, { color: C.danger }]}>Message not sent. Please retry.</Text>}
//     </KeyboardAvoidingView>
//   );
// }

// function MessageBubble({ item, mine, C, radius }) {
//   const time = formatTime(item.createdAt || item.created_at);

//   return (
//     <View
//       style={[
//         styles.bubbleRow,
//         { justifyContent: mine ? 'flex-end' : 'flex-start' },
//       ]}
//     >
//       <View
//         style={[
//           styles.bubble,
//           {
//             backgroundColor: mine ? C.primary : C.surface,
//             borderColor: mine ? C.primary : C.border,
//             borderRadius: radius.lg,
//             borderTopRightRadius: mine ? 4 : radius.lg,
//             borderTopLeftRadius: mine ? radius.lg : 4,
//           },
//         ]}
//       >
//         <Text
//           style={[
//             styles.bubbleText,
//             { color: mine ? C.inverse : C.text },
//           ]}
//         >
//           {item.body}
//         </Text>
//         <Text
//           style={[
//             styles.bubbleTime,
//             {
//               color: mine
//                 ? 'rgba(255,255,255,0.7)'
//                 : C.faint,
//             },
//           ]}
//         >
//           {time}
//         </Text>
//       </View>
//     </View>
//   );
// }

// function formatTime(iso) {
//   if (!iso) return '';
//   try {
//     return new Date(iso).toLocaleTimeString(undefined, {
//       hour: '2-digit',
//       minute: '2-digit',
//     });
//   } catch {
//     return '';
//   }
// }

// const styles = StyleSheet.create({
//   root: { flex: 1 },
//   listContent: { paddingHorizontal: 16, paddingTop: 12 },

//   center: {
//     flex: 1, alignItems: 'center', justifyContent: 'center',
//     gap: 10, padding: 40,
//   },
//   centerText: { fontSize: 12.5, fontWeight: '600', textAlign: 'center' },

//   retryBtn: {
//     paddingHorizontal: 16, paddingVertical: 9,
//     borderWidth: StyleSheet.hairlineWidth, marginTop: 4,
//   },
//   retryText: { fontSize: 12.5, fontWeight: '700' },

//   /* Bubble */
//   bubbleRow: { flexDirection: 'row', marginBottom: 8 },
//   bubble: {
//     maxWidth: '82%',
//     paddingHorizontal: 12,
//     paddingVertical: 8,
//     borderWidth: StyleSheet.hairlineWidth,
//     gap: 3,
//   },
//   bubbleText: {
//     fontSize: 13.5,
//     fontWeight: '500',
//     lineHeight: 18,
//   },
//   bubbleTime: {
//     fontSize: 9.5,
//     fontWeight: '700',
//     letterSpacing: 0.2,
//     alignSelf: 'flex-end',
//   },

//   /* Composer */
//   closedNotice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
//   closedText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '600' },
//   sendError: { paddingHorizontal: 16, paddingVertical: 6, fontSize: 11, fontWeight: '600' },
//   composer: {
//     flexDirection: 'row',
//     alignItems: 'flex-end',
//     gap: 8,
//     paddingTop: 10,
//     paddingHorizontal: 12,
//     borderTopWidth: StyleSheet.hairlineWidth,
//   },
//   inputWrap: {
//     flex: 1,
//     minHeight: 42,
//     maxHeight: 120,
//     paddingHorizontal: 12,
//     paddingVertical: 10,
//     justifyContent: 'center',
//   },
//   input: {
//     fontSize: 13.5,
//     fontWeight: '500',
//     padding: 0,
//     maxHeight: 100,
//   },
//   sendBtn: {
//     width: 42,
//     height: 42,
//     alignItems: 'center',
//     justifyContent: 'center',
//   },
// });



import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, Pressable,
  TextInput, KeyboardAvoidingView, Platform, ActivityIndicator,
  Keyboard,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import AppHeader from '../../src/components/AppHeader';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAuth } from '../../src/providers/AuthProvider';
import { typedApi } from '../../src/core/api/client';
import { queryKeys } from '../../src/core/api/queryKeys';

const HEADER_HEIGHT = 56; // keep in sync with AppHeader height

export default function ChatScreen() {
  const params = useLocalSearchParams();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
  const { colors: C, radius } = useAppTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { user } = useAuth();

  const [body, setBody] = useState('');
  const [focused, setFocused] = useState(false);
  const listRef = useRef(null);

  const chatQ = useQuery({
    queryKey: ['chat', user?.id ?? 'signed-out', id],
    queryFn: () => typedApi.chats.get(String(id)),
    enabled: !!user?.id && !!id,
    refetchInterval: 5000,
    refetchOnWindowFocus: true,
  });

  const q = useQuery({
    queryKey: ['chats', user?.id ?? 'signed-out', id, 'messages'],
    queryFn: () => typedApi.chats.messages(String(id)),
    enabled: !!user?.id && !!id,
    refetchInterval: 5000,
    refetchOnWindowFocus: true,
  });

  const send = useMutation({
    mutationFn: (payload) => typedApi.chats.send(String(id), payload),
    onSuccess: () => {
      setBody('');
      qc.invalidateQueries({ queryKey: ['chats', user?.id ?? 'signed-out', id, 'messages'] });
      qc.invalidateQueries({ queryKey: queryKeys.chats });
    },
  });

  useEffect(() => {
    if (id && user?.id)
      typedApi.chats
        .read(String(id))
        .then(() => qc.invalidateQueries({ queryKey: queryKeys.chats }))
        .catch(() => {});
  }, [id, qc, user?.id]);

  const messages = q.data?.items || [];
  const chatCanSend = q.data?.canSend === true;
  const closedReason = q.data?.closedReason;
  const canSend = chatCanSend && body.trim().length > 0 && !send.isPending;

  const scrollToEnd = useCallback((animated = true) => {
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd?.({ animated });
    });
  }, []);

  const onSend = useCallback(() => {
    if (!canSend) return;
    send.mutate(body.trim());
  }, [canSend, body, send]);

  // Scroll on new message
  useEffect(() => {
    if (messages.length) {
      const t = setTimeout(() => scrollToEnd(true), 60);
      return () => clearTimeout(t);
    }
  }, [messages.length, scrollToEnd]);

  // Scroll when keyboard opens so the last message stays visible
  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => scrollToEnd(false));
    return () => showSub.remove();
  }, [scrollToEnd]);

  const renderItem = useCallback(
    ({ item }) => {
      const mine =
        item.senderId === user?.id ||
        item.sender_id === user?.id ||
        item.mine === true;

      return <MessageBubble item={item} mine={mine} C={C} radius={radius} />;
    },
    [C, radius, user?.id],
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + HEADER_HEIGHT : 0}
      style={[styles.root, { backgroundColor: C.bg }]}
    >
      <AppHeader
        title={chatQ.data?.counterpart?.name || 'Conversation'}
        subtitle={chatQ.data?.job?.title || 'Messages'}
        showBack
      />

      {/* ── Messages ── */}
      {q.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
          <Text style={[styles.centerText, { color: C.muted }]}>
            Loading messages…
          </Text>
        </View>
      ) : q.isError ? (
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={26} color={C.muted} />
          <Text style={[styles.centerText, { color: C.muted }]}>
            {q.error?.status === 403
              ? 'This conversation is not available to your account. Return to Messages and choose one of your conversations.'
              : 'This conversation could not be loaded. It may have been deleted because the job completed or closed.'}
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
            <Text style={[styles.retryText, { color: C.primary }]}>Try again</Text>
          </Pressable>
          {q.error?.status === 403 && (
            <Pressable
              onPress={() => router.replace('/chats')}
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
                Back to Messages
              </Text>
            </Pressable>
          )}
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(x) => String(x.id)}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onContentSizeChange={() => scrollToEnd(true)}
          onLayout={() => scrollToEnd(false)}
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons
                name="chatbubble-ellipses-outline"
                size={26}
                color={C.muted}
              />
              <Text style={[styles.centerText, { color: C.muted }]}>
                Say hello to get started.
              </Text>
            </View>
          }
        />
      )}

      {/* ── Composer ── */}
      {q.isLoading || q.isError ? null : q.data && !chatCanSend ? (
        <View
          style={[
            styles.closedNotice,
            {
              backgroundColor: C.surface,
              borderTopColor: C.border,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <Ionicons
            name={closedReason === 'DISPUTE' ? 'alert-circle-outline' : 'lock-closed-outline'}
            size={18}
            color={closedReason === 'DISPUTE' ? C.warning : C.muted}
          />
          <Text style={[styles.closedText, { color: C.muted }]}>
            {closedReason === 'DISPUTE'
              ? 'Messaging is paused while this job is under dispute. You can still review previous messages.'
              : 'This conversation is closed because the job is no longer active.'}
          </Text>
        </View>
      ) : (
        <View
          style={[
            styles.composer,
            {
              backgroundColor: C.surface,
              borderTopColor: C.border,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <View
            style={[
              styles.inputWrap,
              {
                backgroundColor: C.surfaceAlt,
                borderColor: focused ? C.primary : C.border,
                borderWidth: focused ? 1.5 : StyleSheet.hairlineWidth,
                borderRadius: radius.lg,
              },
            ]}
          >
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder="Message"
              placeholderTextColor={C.faint}
              selectionColor={C.primary}
              multiline
              editable={chatCanSend && !send.isPending}
              maxLength={4000}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              style={[styles.input, { color: C.text }]}
            />
          </View>

          <Pressable
            onPress={onSend}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            accessibilityState={{ disabled: !canSend, busy: send.isPending }}
            style={({ pressed }) => [
              styles.sendBtn,
              {
                backgroundColor: canSend ? C.primary : C.surfaceAlt,
                borderRadius: radius.lg,
                opacity: pressed && canSend ? 0.85 : 1,
                transform: [{ scale: pressed && canSend ? 0.96 : 1 }],
              },
            ]}
          >
            {send.isPending ? (
              <ActivityIndicator size="small" color={C.inverse} />
            ) : (
              <Ionicons
                name="arrow-up"
                size={18}
                color={canSend ? C.inverse : C.faint}
              />
            )}
          </Pressable>
        </View>
      )}

      {send.isError && chatCanSend && (
        <Text style={[styles.sendError, { color: C.danger }]}>
          Message not sent. Please retry.
        </Text>
      )}
    </KeyboardAvoidingView>
  );
}

function MessageBubble({ item, mine, C, radius }) {
  const time = formatTime(item.createdAt || item.created_at);

  return (
    <View
      style={[
        styles.bubbleRow,
        { justifyContent: mine ? 'flex-end' : 'flex-start' },
      ]}
    >
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: mine ? C.primary : C.surface,
            borderColor: mine ? C.primary : C.border,
            borderRadius: radius.lg,
            borderTopRightRadius: mine ? 4 : radius.lg,
            borderTopLeftRadius: mine ? radius.lg : 4,
          },
        ]}
      >
        <Text
          style={[styles.bubbleText, { color: mine ? C.inverse : C.text }]}
        >
          {item.body}
        </Text>
        <Text
          style={[
            styles.bubbleTime,
            { color: mine ? 'rgba(255,255,255,0.7)' : C.faint },
          ]}
        >
          {time}
        </Text>
      </View>
    </View>
  );
}

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },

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

  bubbleRow: { flexDirection: 'row', marginBottom: 8 },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 3,
  },
  bubbleText: { fontSize: 13.5, fontWeight: '500', lineHeight: 18 },
  bubbleTime: {
    fontSize: 9.5, fontWeight: '700',
    letterSpacing: 0.2, alignSelf: 'flex-end',
  },

  closedNotice: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 18, paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  closedText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  sendError: {
    paddingHorizontal: 16, paddingVertical: 6,
    fontSize: 11, fontWeight: '600',
  },
  composer: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8,
    paddingTop: 10, paddingHorizontal: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inputWrap: {
    flex: 1, minHeight: 42, maxHeight: 120,
    paddingHorizontal: 12, paddingVertical: 10,
    justifyContent: 'center',
  },
  input: {
    fontSize: 13.5, fontWeight: '500',
    padding: 0, maxHeight: 100,
  },
  sendBtn: {
    width: 42, height: 42,
    alignItems: 'center', justifyContent: 'center',
  },
});