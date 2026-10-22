import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, KeyboardAvoidingView,
  Platform, Pressable,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import AppHeader from '../../../src/components/AppHeader';
import { Field, Button } from '../../../src/components/ui';
import { API } from '../../../src/lib/api';
import { useAuth } from '../../../src/providers/AuthProvider';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import { withAlpha } from '../../../src/lib/color';
import { formatMoney } from '../../../src/lib/format';

const MIN_MESSAGE = 10;
const MAX_MESSAGE = 500;
const QUICK_AMOUNTS = [500, 1000, 2500];

export default function SubmitQuote() {

  const { id } = useLocalSearchParams();
  const r = useRouter();
  const { user } = useAuth();
  const { colors: C, radius } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [amount, setAmount] = useState('');
  const [estimated, setEstimated] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(null);
  const [jobMeta, setJobMeta] = useState({ title: '', clientName: '' });

  const messageRef = useRef(null);

  const role = user?.role ?? '';
  const isPro = role === 'pro';

  useEffect(() => {
    if (!isPro) r.replace(`/job/${id}`);
  }, [isPro, id, r]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await API.jobs.get(id);
        if (!alive) return;
        setJobMeta({
          title: res?.data?.title || '',
          clientName: res?.data?.client?.profile?.fullName || 'the client',
        });
      } catch {
        // non-fatal — the success screen falls back to defaults
      }
    })();
    return () => { alive = false; };
  }, [id]);

  const amountCents = useMemo(() => {
    const cleaned = amount.replace(/[^\d.]/g, '');
    if (!cleaned) return 0;
    const n = Number(cleaned);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.round(n * 100);
  }, [amount]);

  const priceValid = amountCents >= 100;
  const messageValid = message.trim().length >= MIN_MESSAGE;
  const estimatedHours = useMemo(() => {
    const n = Number(estimated.replace(/[^\d]/g, ''));
    return Number.isSafeInteger(n) && n >= 1 && n <= 1000 ? n : null;
  }, [estimated]);
  const estimatedValid = !estimated.trim() || estimatedHours != null;
  const canSubmit = priceValid && messageValid && estimatedValid && !submitting;

  // Single status slot — error OR hint
  const status = useMemo(() => {
    if (error) return { kind: 'error', text: error };
    if (amountCents > 0 && amountCents < 100)
      return { kind: 'hint', text: 'Enter at least R1.00.' };
    if (message.trim().length > 0 && !messageValid)
      return { kind: 'hint', text: `Add at least ${MIN_MESSAGE} characters.` };
    if (!estimatedValid)
      return { kind: 'hint', text: 'Time estimate must be whole hours (1–1000).' };
    return null;
  }, [error, amountCents, message, messageValid, estimatedValid]);

  // CTA label reflects what's blocking
  const ctaLabel = useMemo(() => {
    if (submitting) return 'Sending…';
    if (!priceValid) return 'Add a price';
    if (!messageValid) return 'Add a proposal';
    return 'Send quote';
  }, [submitting, priceValid, messageValid]);

  const completedSteps = [priceValid, messageValid].filter(Boolean).length;

  const estimateRef = useRef(null);

  const applyQuickAmount = useCallback((n) => {
    setAmount(String(n));
    if (error) setError('');
  }, [error]);

  const submit = useCallback(async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError('');
    try {
      await API.jobs.createQuote({
        jobId: String(id),
        amountCents,
        estimatedHours: estimatedHours ?? undefined,
        message: message.trim(),
      });
      r.replace({
        pathname: `/job/${id}/quote-submitted`,
        params: {
          amount: String(amountCents),
          message: message.trim(),
          jobTitle: jobMeta.title,
          clientName: jobMeta.clientName,
        },
      });
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Could not submit your quote.');
    } finally {
      setSubmitting(false);
    }
  }, [canSubmit, id, amountCents, estimatedHours, message, r]);

  if (!isPro) return null;

  const previewAmount = amountCents > 0 ? formatMoney(amountCents / 100) : '—';

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Submit a quote" subtitle="Proposal" showBack />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: insets.bottom + 160 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Progress strip ── */}
          <View style={styles.progressRow}>
            <View style={styles.progressTrack}>
              {[0, 1].map((i) => (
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
              {completedSteps}/2 · {completedSteps === 2 ? 'Ready' : 'Complete to send'}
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
            {/* Price field */}
            <Field
              label="YOUR PRICE (ZAR)"
              icon="cash-outline"
              value={amount}
              onChangeText={(v) => { setAmount(v); if (error) setError(''); }}
              placeholder="1500.00"
              keyboardType="decimal-pad"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => messageRef.current?.focus()}
              focused={focused === 'amount'}
              onFocus={() => setFocused('amount')}
              onBlur={() => setFocused(null)}
            />

            {/* Time estimate field — optional whole hours */}
            <Field
              ref={estimateRef}
              label="TIME ESTIMATE (HOURS) · OPTIONAL"
              icon="time-outline"
              value={estimated}
              onChangeText={(v) => { setEstimated(v); if (error) setError(''); }}
              placeholder="e.g. 4"
              keyboardType="number-pad"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => messageRef.current?.focus()}
              focused={focused === 'estimated'}
              onFocus={() => setFocused('estimated')}
              onBlur={() => setFocused(null)}
              maxLength={4}
            />

            {/* Live price helper + quick-fill chips */}
            <View style={styles.priceAux}>
              <Text style={[styles.priceHelper, { color: C.muted }]}>
                {amountCents > 0
                  ? `Clients will see ${formatMoney(amountCents / 100)} as the headline.`
                  : 'This is the headline number clients compare first.'}
              </Text>
              <View style={styles.chipsRow}>
                {QUICK_AMOUNTS.map((n) => {
                  const active = amountCents === n * 100;
                  return (
                    <Pressable
                      key={n}
                      onPress={() => applyQuickAmount(n)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.chip,
                        {
                          backgroundColor: active ? C.primary : 'transparent',
                          borderColor: active ? C.primary : C.border,
                          opacity: pressed ? 0.85 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? '#fff' : C.muted },
                        ]}
                      >
                        R {n.toLocaleString()}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Proposal writing prompt */}
            <View style={styles.promptRow}>
              <Ionicons name="bulb-outline" size={13} color={C.muted} />
              <Text style={[styles.promptText, { color: C.muted }]}>
                Cover approach, timeline, and what's included. Specific proposals win more work.
              </Text>
            </View>

            <Field
              ref={messageRef}
              label={`PROPOSAL · ${message.length}/${MAX_MESSAGE}`}
              icon="document-text-outline"
              value={message}
              onChangeText={(v) => { setMessage(v); if (error) setError(''); }}
              placeholder="Describe your approach, timeline, what's included."
              multiline
              minHeight={140}
              maxHeight={260}
              maxLength={MAX_MESSAGE}
              focused={focused === 'message'}
              onFocus={() => setFocused('message')}
              onBlur={() => setFocused(null)}
            />
          </View>

          {/* ── Preview row ── */}
          {amountCents > 0 && (
            <View
              style={[
                styles.previewRow,
                {
                  backgroundColor: withAlpha(C.primary, 0.06),
                  borderColor: withAlpha(C.primary, 0.18),
                  borderRadius: radius.md,
                },
              ]}
            >
              <View style={styles.previewIcon}>
                <Ionicons name="eye-outline" size={14} color={C.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.previewEyebrow, { color: C.primary }]}>
                  CLIENT PREVIEW
                </Text>
                <Text
                  style={[styles.previewText, { color: C.text }]}
                  numberOfLines={1}
                >
                  {previewAmount}
                  {message.trim() ? ` · ${message.trim().split('\n')[0]}` : ''}
                </Text>
              </View>
            </View>
          )}

          {/* ── Inline status (error OR hint) ── */}
          {!!status && (
            <View
              accessibilityLiveRegion="polite"
              style={[
                styles.statusRow,
                status.kind === 'error'
                  ? {
                      backgroundColor: withAlpha(C.danger, 0.08),
                      borderColor: withAlpha(C.danger, 0.25),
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
            loading={submitting}
            icon="arrow-forward"
          >
            {ctaLabel}
          </Button>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 8 },

  /* Progress strip */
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

  /* Form card */
  card: {
    padding: 16,
    gap: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },

  /* Price aux (helper + chips) */
  priceAux: { gap: 10, marginTop: -6 },
  priceHelper: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '600',
  },
  chipsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },

  /* Proposal prompt */
  promptRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: -6,
    paddingHorizontal: 2,
  },
  promptText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '600',
  },

  /* Preview row */
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  previewIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewEyebrow: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  previewText: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },

  /* Status slot */
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    marginTop: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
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