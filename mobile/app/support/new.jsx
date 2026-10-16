import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import AppHeader from '../../src/components/AppHeader';
import { Button } from '../../src/components/ui';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { withAlpha } from '../../src/lib/color';
import { useAuth } from '../../src/providers/AuthProvider';
import { typedApi } from '../../src/core/api/client';
import { queryKeys } from '../../src/core/api/queryKeys';

const CATEGORIES = [
  { key: 'ACCOUNT', label: 'Account', icon: 'person-outline', blurb: 'Login, profile, contact info' },
  { key: 'PAYMENT', label: 'Payment', icon: 'card-outline', blurb: 'Payouts, escrow, billing' },
  { key: 'JOB', label: 'Job', icon: 'briefcase-outline', blurb: 'Quotes, work, milestones' },
  { key: 'VERIFICATION', label: 'Verification', icon: 'shield-checkmark-outline', blurb: 'ID, documents, KYC' },
  { key: 'SAFETY', label: 'Safety', icon: 'warning-outline', blurb: 'Harassment, scams, threats' },
  { key: 'OTHER', label: 'Other', icon: 'ellipsis-horizontal', blurb: 'Something else' },
];

const MIN_SUBJECT = 5;
const MAX_SUBJECT = 120;
const MIN_MESSAGE = 10;
const MAX_MESSAGE = 4000;

export default function NewSupportTicket() {
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useAuth();
  const params = useLocalSearchParams();

  const initialCategory = useMemo(() => {
    const raw = String(params.category || '').toUpperCase();
    return CATEGORIES.find((c) => c.key === raw)?.key ?? 'OTHER';
  }, [params.category]);

  const [subject, setSubject] = useState(
    typeof params.subject === 'string' ? params.subject : ''
  );
  const [category, setCategory] = useState(initialCategory);
  const [message, setMessage] = useState('');
  const [focused, setFocused] = useState(null);
  const [error, setError] = useState('');

  const isSafety = category === 'SAFETY';
  const derivedPriority = isSafety ? 'HIGH' : 'NORMAL';

  const subjectValid = subject.trim().length >= MIN_SUBJECT;
  const messageValid = message.trim().length >= MIN_MESSAGE;
  const canSubmit = subjectValid && messageValid;
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Progress
  const completedSteps = [
    !!category,
    subjectValid,
    messageValid,
  ].filter(Boolean).length;

  // Status slot
  const status = useMemo(() => {
    if (error) return { kind: 'error', text: error };
    if (subject.length > 0 && !subjectValid)
      return { kind: 'hint', text: `Subject needs at least ${MIN_SUBJECT} characters.` };
    if (message.length > 0 && !messageValid)
      return { kind: 'hint', text: `Details need at least ${MIN_MESSAGE} characters.` };
    return null;
  }, [error, subject, subjectValid, message, messageValid]);

  // CTA label
  const ctaLabel = useMemo(() => {
    if (isSubmitting) return 'Submitting…';
    if (!subjectValid) return 'Add a subject';
    if (!messageValid) return 'Add details';
    return 'Submit ticket';
  }, [subjectValid, messageValid]);

  const mutation = useMutation({
    mutationFn: async () => {
      setIsSubmitting(true);
      try { return await typedApi.support.create({
        subject: subject.trim(),
        category,
        message: message.trim(),
        priority: derivedPriority,
      }); } finally { setIsSubmitting(false); }
    },
    onSuccess: async (ticket) => {
      await qc.invalidateQueries({ queryKey: queryKeys.supportTickets });
      router.replace(`/support/${ticket.id}`);
    },
    onError: (e) => {
      const msg = e?.message || 'Please try again.';
      setError(msg);
      Alert.alert('Could not create ticket', msg);
    },
  });

  const submit = useCallback(() => {
    if (!canSubmit || mutation.isPending) return;
    setError('');
    mutation.mutate();
  }, [canSubmit, mutation]);

  const renderCategory = (c) => {
    const active = category === c.key;
    return (
      <Pressable
        key={c.key}
        onPress={() => setCategory(c.key)}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        accessibilityLabel={c.label}
        style={({ pressed }) => [
          styles.catTile,
          {
            backgroundColor: active
              ? withAlpha(C.primary, isDark ? 0.14 : 0.08)
              : C.surface,
            borderColor: active ? withAlpha(C.primary, 0.4) : C.border,
            borderRadius: radius.md,
            opacity: pressed ? 0.9 : 1,
          },
        ]}
      >
        <View
          style={[
            styles.catIcon,
            {
              backgroundColor: active
                ? withAlpha(C.primary, isDark ? 0.22 : 0.14)
                : C.surfaceAlt,
              borderRadius: radius.sm,
            },
          ]}
        >
          <Ionicons
            name={c.icon}
            size={16}
            color={active ? C.primary : C.muted}
          />
        </View>
        <Text
          style={[
            styles.catLabel,
            { color: active ? C.primary : C.text },
          ]}
        >
          {c.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="New support ticket" subtitle="CONTACT SUPPORT" showBack />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: insets.bottom + 180 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Progress strip ── */}
          <View style={styles.progressRow}>
            <View style={styles.progressTrack}>
              {[0, 1, 2].map((i) => (
                <View
                  key={i}
                  style={[
                    styles.progressSeg,
                    { backgroundColor: i < completedSteps ? C.primary : C.border },
                  ]}
                />
              ))}
            </View>
            <Text style={[styles.progressLabel, { color: C.muted }]}>
              {completedSteps}/3 · {completedSteps === 3 ? 'Ready' : 'Complete to send'}
            </Text>
          </View>

          {/* ── Category card ── */}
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
            <Text style={[styles.cardEyebrow, { color: C.muted }]}>
              ISSUE CATEGORY
            </Text>

            <View style={styles.catGrid}>
              {CATEGORIES.map(renderCategory)}
            </View>

            {/* Priority hint (only when it changes) */}
            <View style={styles.priorityRow}>
              <View
                style={[
                  styles.priorityPill,
                  {
                    backgroundColor: isSafety
                      ? withAlpha(C.danger, isDark ? 0.18 : 0.10)
                      : C.surfaceAlt,
                    borderColor: isSafety
                      ? withAlpha(C.danger, 0.3)
                      : C.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.priorityDot,
                    { backgroundColor: isSafety ? C.danger : C.muted },
                  ]}
                />
                <Text
                  style={[
                    styles.priorityText,
                    { color: isSafety ? C.danger : C.muted },
                  ]}
                >
                  PRIORITY · {derivedPriority}
                </Text>
              </View>
              <Text style={[styles.priorityBlurb, { color: C.muted }]}>
                {isSafety
                  ? 'Safety issues are escalated immediately.'
                  : 'Standard queue · average first reply under 4h.'}
              </Text>
            </View>
          </View>

          {/* ── Subject & Details card ── */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: C.surface,
                borderColor: C.border,
                borderRadius: radius.xl,
                marginTop: 12,
              },
            ]}
          >
            {/* Subject */}
            <Text style={[styles.cardEyebrow, { color: C.muted }]}>
              SUBJECT · MIN {MIN_SUBJECT} CHARS · {subject.length}/{MAX_SUBJECT}
            </Text>
            <TextInput
              value={subject}
              onChangeText={(v) => {
                setSubject(v);
                if (error) setError('');
              }}
              maxLength={MAX_SUBJECT}
              placeholder="Briefly describe the issue"
              placeholderTextColor={C.muted}
              returnKeyType="next"
              style={[
                styles.input,
                {
                  color: C.text,
                  backgroundColor: C.surfaceAlt,
                  borderColor: focused === 'subject' ? C.primary : C.border,
                  borderRadius: radius.md,
                },
              ]}
              onFocus={() => setFocused('subject')}
              onBlur={() => setFocused(null)}
            />

            {/* Details */}
            <Text style={[styles.cardEyebrow, { color: C.muted, marginTop: 14 }]}>
              DETAILS · MIN {MIN_MESSAGE} CHARS · {message.length}/{MAX_MESSAGE}
            </Text>
            <TextInput
              value={message}
              onChangeText={(v) => {
                setMessage(v);
                if (error) setError('');
              }}
              maxLength={MAX_MESSAGE}
              multiline
              textAlignVertical="top"
              placeholder="Tell us what happened and what you need help with…"
              placeholderTextColor={C.muted}
              style={[
                styles.input,
                styles.inputMultiline,
                {
                  color: C.text,
                  backgroundColor: C.surfaceAlt,
                  borderColor: focused === 'message' ? C.primary : C.border,
                  borderRadius: radius.md,
                },
              ]}
              onFocus={() => setFocused('message')}
              onBlur={() => setFocused(null)}
            />
          </View>

          {/* ── Security note ── */}
          <View
            style={[
              styles.securityNote,
              {
                backgroundColor: withAlpha(C.warning, isDark ? 0.10 : 0.06),
                borderColor: withAlpha(C.warning, 0.24),
                borderRadius: radius.md,
                marginTop: 12,
              },
            ]}
          >
            <View style={styles.securityHead}>
              <Ionicons name="lock-closed-outline" size={14} color={C.warning} />
              <Text style={[styles.securityTitle, { color: C.text }]}>
                Never include
              </Text>
            </View>
            <View style={styles.securityList}>
              <SecurityBullet C={C} text="Passwords or one-time codes" />
              <SecurityBullet C={C} text="Full card numbers or bank PINs" />
              <SecurityBullet C={C} text="ID numbers or passport scans" />
            </View>
            <Text style={[styles.securityFooter, { color: C.muted }]}>
              For payment disputes on an active job, use the dedicated dispute flow so escrow protections apply.
            </Text>
          </View>

          {/* ── Response time note ── */}
          <View style={styles.responseRow}>
            <Ionicons name="time-outline" size={12} color={C.muted} />
            <Text style={[styles.responseText, { color: C.muted }]}>
              {user?.email
                ? `Replies go to ${user.email}`
                : 'You’ll receive replies here and by email.'}
            </Text>
          </View>

          {/* ── Status slot ── */}
          {!!status && (
            <View
              accessibilityLiveRegion="polite"
              style={[
                styles.statusRow,
                status.kind === 'error'
                  ? {
                      backgroundColor: withAlpha(C.danger, 0.08),
                      borderColor: withAlpha(C.danger, 0.25),
                      borderRadius: radius.md,
                    }
                  : {
                      backgroundColor: 'transparent',
                      borderColor: 'transparent',
                    },
              ]}
            >
              <Ionicons
                name={status.kind === 'error' ? 'alert-circle' : 'information-circle-outline'}
                size={14}
                color={status.kind === 'error' ? C.danger : C.muted}
              />
              <Text
                style={[
                  styles.statusText,
                  { color: status.kind === 'error' ? C.danger : C.muted },
                ]}
              >
                {status.text}
              </Text>
            </View>
          )}
        </ScrollView>

        {/* ── Sticky CTA ── */}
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
            onPress={submit}
            disabled={!canSubmit}
            loading={mutation.isPending}
            icon="arrow-forward"
          >
            {ctaLabel}
          </Button>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/* ── Security bullet ── */
function SecurityBullet({ C, text }) {
  return (
    <View style={styles.securityItem}>
      <View style={[styles.securityDot, { backgroundColor: C.warning }]} />
      <Text style={[styles.securityItemText, { color: C.muted }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 8 },

  /* Progress */
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
    marginBottom: 16,
  },
  progressTrack: { flex: 1, flexDirection: 'row', gap: 4 },
  progressSeg: { flex: 1, height: 3, borderRadius: 2 },
  progressLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },

  /* Card */
  card: {
    padding: 16,
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  cardEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
  },

  /* Category grid */
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catTile: {
    width: '48.5%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  catIcon: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: -0.1,
  },

  /* Priority hint */
  priorityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
    marginTop: 4,
  },
  priorityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  priorityDot: { width: 5, height: 5, borderRadius: 3 },
  priorityText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  priorityBlurb: {
    flex: 1,
    fontSize: 11,
    lineHeight: 14.5,
    fontWeight: '600',
  },

  /* Inputs */
  input: {
    paddingHorizontal: 13,
    paddingVertical: 12,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 19,
    borderWidth: StyleSheet.hairlineWidth,
  },
  inputMultiline: {
    minHeight: 150,
    paddingTop: 12,
  },

  /* Security note */
  securityNote: {
    padding: 12,
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  securityHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  securityTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  securityList: { gap: 4, paddingLeft: 2 },
  securityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  securityDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  securityItemText: {
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  securityFooter: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '500',
    marginTop: 2,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.2)',
  },

  /* Response note */
  responseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
    paddingHorizontal: 2,
  },
  responseText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
  },

  /* Status slot */
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    marginTop: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statusText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 15,
  },

  /* Sticky CTA */
  ctaBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 14,
    paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});