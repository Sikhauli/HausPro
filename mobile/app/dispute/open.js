import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import AppHeader from '../../src/components/AppHeader';
import { Field, Button } from '../../src/components/ui';
import { API } from '../../src/lib/api';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { withAlpha } from '../../src/lib/color';

export default function OpenDispute() {
  const { jobId } = useLocalSearchParams();
  const resolvedJobId = Array.isArray(jobId) ? jobId[0] : jobId;
  const r = useRouter();
  const { colors: C, radius } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(false);

  const canSubmit = reason.trim().length >= 10 && !loading;

  const go = useCallback(async () => {
    if (!canSubmit) return;
    setLoading(true);
    setError('');
    try {
      if (!resolvedJobId) throw new Error('Job ID is missing. Reopen the dispute from the job details.');
      await API.disputes.open({ job_id: resolvedJobId, reason: reason.trim() });
      r.back();
    } catch (e) {
      setError(
        e?.userMessage || e?.message || 'Could not open a dispute. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [canSubmit, resolvedJobId, reason, r]);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Open dispute" subtitle="Escrow" showBack />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: insets.bottom + 140 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Intro ── */}
          <View style={styles.intro}>
            <View
              style={[
                styles.iconBubble,
                {
                  backgroundColor: withAlpha(C.danger, 0.10),
                  borderRadius: radius.md,
                },
              ]}
            >
              <Ionicons name="warning-outline" size={22} color={C.danger} />
            </View>
            <Text style={[styles.title, { color: C.text }]}>
              Raise a dispute
            </Text>
            <Text style={[styles.subtitle, { color: C.muted }]}>
              Describe what went wrong. Funds remain protected while our team reviews the dispute.
            </Text>
          </View>

          {/* ── Form card ── */}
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
            <Field
              label="REASON"
              icon="document-text-outline"
              value={reason}
              onChangeText={(v) => {
                setReason(v);
                if (error) setError('');
              }}
              placeholder="Explain what happened. Include dates, amounts, and any context that helps us understand."
              multiline
              minHeight={130}
              maxHeight={260}
              focused={focused}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              hint="Be specific. Vague disputes take longer to resolve."
            />

            {!!error && <ErrorRow message={error} />}
          </View>

          {/* ── What happens ── */}
          <View
            style={[
              styles.infoCard,
              {
                backgroundColor: C.surface,
                borderColor: C.border,
                borderRadius: radius.xl,
              },
            ]}
          >
            <Text style={[styles.infoEyebrow, { color: C.muted }]}>
              WHAT HAPPENS NEXT
            </Text>
            <InfoStep n={1} text="Funds remain protected during review." C={C} />
            <InfoStep n={2} text="Both parties can submit evidence." C={C} />
            <InfoStep n={3} text="Haus reviews and issues a resolution." C={C} />
          </View>

          {/* ── Guardrail note ── */}
          <View
            style={[
              styles.note,
              {
                backgroundColor: withAlpha(C.warning, 0.08),
                borderColor: withAlpha(C.warning, 0.22),
                borderRadius: radius.md,
              },
            ]}
          >
            <Ionicons
              name="information-circle"
              size={15}
              color={C.warning}
            />
            <Text style={[styles.noteText, { color: C.warning }]}>
              Disputes are available while funds remain unsettled. If a payout has already been verified, contact support instead.
            </Text>
          </View>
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
            onPress={go}
            disabled={!canSubmit}
            loading={loading}
            icon="arrow-forward"
            variant="primary"
            style={[
              { backgroundColor: canSubmit ? C.danger : withAlpha(C.danger, 0.4) },
            ]}
          >
            Open dispute
          </Button>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/* ── Small helpers ── */

function ErrorRow({ message }) {
  const { colors: C, radius } = useAppTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.errorRow,
        {
          backgroundColor: withAlpha(C.danger, 0.08),
          borderColor: withAlpha(C.danger, 0.25),
          borderRadius: radius.md,
        },
      ]}
    >
      <Ionicons name="alert-circle" size={14} color={C.danger} />
      <Text style={[styles.errorText, { color: C.danger }]}>{message}</Text>
    </View>
  );
}

function InfoStep({ n, text, C }) {
  return (
    <View style={styles.infoStep}>
      <View style={[styles.infoNum, { backgroundColor: withAlpha(C.primary, 0.10) }]}>
        <Text style={[styles.infoNumText, { color: C.primary }]}>{n}</Text>
      </View>
      <Text style={[styles.infoText, { color: C.muted }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 16 },

  /* Intro */
  intro: { alignItems: 'center', gap: 10, marginBottom: 24, marginTop: 8 },
  iconBubble: {
    width: 52, height: 52,
    alignItems: 'center', justifyContent: 'center',
  },
  title: {
    fontSize: 24, fontWeight: '800',
    letterSpacing: -0.6, lineHeight: 28, textAlign: 'center',
  },
  subtitle: {
    fontSize: 12.5, fontWeight: '500',
    lineHeight: 17, textAlign: 'center', maxWidth: 320,
  },

  /* Form card */
  card: {
    padding: 16, gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },

  /* Error */
  errorRow: {
    flexDirection: 'row', alignItems: 'center',
    gap: 8, padding: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorText: { fontSize: 11.5, fontWeight: '600', flex: 1 },

  /* Info card */
  infoCard: {
    padding: 16, gap: 10, marginTop: 12,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  infoEyebrow: {
    fontSize: 10, fontWeight: '800', letterSpacing: 1.4,
    marginBottom: 2,
  },
  infoStep: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoNum: {
    width: 22, height: 22, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center',
  },
  infoNumText: { fontSize: 10, fontWeight: '800' },
  infoText: { flex: 1, fontSize: 12.5, lineHeight: 17 },

  /* Note */
  note: {
    flexDirection: 'row', alignItems: 'flex-start',
    gap: 8, padding: 12, marginTop: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  noteText: { flex: 1, fontSize: 11.5, lineHeight: 16, fontWeight: '600' },

  /* CTA */
  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingTop: 14, paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});