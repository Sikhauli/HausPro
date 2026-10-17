import React, { useEffect, useCallback, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, AppState, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import AppHeader from '../../../src/components/AppHeader';
import { Button } from '../../../src/components/ui';
import { API } from '../../../src/lib/api';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import { withAlpha } from '../../../src/lib/color';
import { formatMoney } from '../../../src/lib/format';

const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 5 * 60 * 1000;

export default function PaymentPending() {
  const { id: jobId, paymentId, quoteId } = useLocalSearchParams();
  const r = useRouter();
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [phase, setPhase] = useState('polling'); // polling | slow | failed | expired
  const [attempts, setAttempts] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const startedAtRef = useRef(Date.now());
  const stoppedRef = useRef(false);
  const checkInFlightRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);

  const stop = useCallback(() => { stoppedRef.current = true; }, []);

  const checkOnce = useCallback(async () => {
    if (stoppedRef.current || !paymentId || checkInFlightRef.current) return null;
    checkInFlightRef.current = true;
    try {
      const res = await API.payments.get(paymentId);
      const status = String(res?.data?.status || '').toUpperCase();
      const intentStatus = String(res?.data?.paymentIntent?.status || '').toUpperCase();
      const effective = status || intentStatus;

      if (effective === 'PAID' || effective === 'SUCCEEDED' || effective === 'CONFIRMED') {
        stop();
        r.replace({
          pathname: '/job/[id]/payment-success',
          params: { id: String(jobId), paymentId: String(paymentId) },
        });
        return effective;
      }
      if (effective === 'FAILED' || effective === 'CANCELLED') {
        stop();
        setPhase('failed');
        setErrorMsg(res?.data?.failureReason || 'The payment was declined.');
        return effective;
      }
      if (effective === 'EXPIRED') {
        stop();
        setPhase('expired');
        return effective;
      }
      return effective || 'PENDING';
    } catch (e) {
      // Retry transient network failures on the next scheduled tick.
      return null;
    } finally {
      checkInFlightRef.current = false;
    }
  }, [paymentId, jobId, r, stop]);

  // Poll loop
  useEffect(() => {
    let cancelled = false;
    let timer;

    const tick = async () => {
      if (cancelled || stoppedRef.current) return;
      const elapsed = Date.now() - startedAtRef.current;
      if (elapsed > POLL_TIMEOUT_MS) {
        setPhase('slow');
        return; // stop polling, let user act
      }
      await checkOnce();
      setAttempts((a) => a + 1);
      if (!cancelled && !stoppedRef.current) {
        timer = setTimeout(tick, POLL_INTERVAL_MS);
      }
    };
    tick();

    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [checkOnce]);

  // Re-poll immediately when the app returns to the foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (appStateRef.current.match(/inactive|background/) && next === 'active') {
        checkOnce();
      }
      appStateRef.current = next;
    });
    return () => sub.remove();
  }, [checkOnce]);

  const onManualCheck = useCallback(async () => {
    setPhase('polling');
    startedAtRef.current = Date.now();
    stoppedRef.current = false;
    await checkOnce();
  }, [checkOnce]);

  const onRetry = useCallback(() => {
    r.replace({
      pathname: '/job/[id]/checkout',
      params: { id: String(jobId), quoteId: String(quoteId || '') },
    });
  }, [r, jobId, quoteId]);

  const steps = [
    { key: 'initiated', label: 'Payment initiated', caption: 'Just now' },
    { key: 'bank', label: 'Bank confirms', caption: phase === 'polling' ? 'Checking…' : 'Pending' },
    { key: 'escrow', label: 'Escrow funded', caption: 'Next' },
  ];

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Confirming payment" subtitle="ESCROW" showBack />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 160 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Hero ── */}
        <View style={styles.hero}>
          <View
            style={[
              styles.heroRing,
              {
                backgroundColor: withAlpha(C.warning, isDark ? 0.14 : 0.10),
                borderColor: withAlpha(C.warning, 0.28),
              },
            ]}
          >
            {phase === 'polling' ? (
              <ActivityIndicator color={C.warning} />
            ) : phase === 'failed' || phase === 'expired' ? (
              <Ionicons name="close" size={28} color={C.danger} />
            ) : (
              <Ionicons name="time-outline" size={28} color={C.warning} />
            )}
          </View>

          <Text style={[styles.heroTitle, { color: C.text }]}>
            {phase === 'polling' && 'Confirming with your bank'}
            {phase === 'slow' && 'Still waiting on the bank'}
            {phase === 'failed' && 'Payment failed'}
            {phase === 'expired' && 'Payment session expired'}
          </Text>
          <Text style={[styles.heroSub, { color: C.muted }]}>
            {phase === 'polling' &&
              'This usually takes a few seconds. Keep the app open.'}
            {phase === 'slow' &&
              'The bank is taking longer than usual. You can keep this open or check again.'}
            {phase === 'failed' && errorMsg}
            {phase === 'expired' &&
              'For your safety the session closed. Start a new payment to continue.'}
          </Text>
        </View>

        {/* ── Timeline ── */}
        {phase !== 'failed' && phase !== 'expired' && (
          <View
            style={[
              styles.timeline,
              {
                backgroundColor: C.surface,
                borderColor: C.border,
                borderRadius: radius.lg,
              },
            ]}
          >
            {steps.map((s, i) => {
              const done = i === 0;
              const active = i === 1 && phase === 'polling';
              const tone = done ? C.success : active ? C.warning : C.muted;
              return (
                <View key={s.key} style={styles.step}>
                  <View
                    style={[
                      styles.stepDot,
                      {
                        backgroundColor: withAlpha(tone, isDark ? 0.18 : 0.10),
                        borderColor: withAlpha(tone, 0.3),
                      },
                    ]}
                  >
                    {done ? (
                      <Ionicons name="checkmark" size={12} color={tone} />
                    ) : active ? (
                      <View style={[styles.stepPulse, { backgroundColor: tone }]} />
                    ) : (
                      <View style={[styles.stepInner, { backgroundColor: tone }]} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.stepLabel, { color: C.text }]}>{s.label}</Text>
                    <Text style={[styles.stepCaption, { color: C.muted }]}>{s.caption}</Text>
                  </View>
                  {done && (
                    <Ionicons name="checkmark-circle" size={16} color={C.success} />
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* ── Reassurance ── */}
        <View
          style={[
            styles.note,
            {
              backgroundColor: withAlpha(C.primary, isDark ? 0.10 : 0.06),
              borderColor: withAlpha(C.primary, 0.18),
              borderRadius: radius.md,
            },
          ]}
        >
          <Ionicons name="lock-closed" size={14} color={C.primary} />
          <Text style={[styles.noteText, { color: C.muted }]}>
            Funds are only released when you confirm the work is complete. If
            you leave this screen, we’ll keep checking in the background.
          </Text>
        </View>
      </ScrollView>

      {/* ── Sticky actions ── */}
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
        {phase === 'polling' && (
          <Button onPress={onManualCheck} loading disabled>
            Checking…
          </Button>
        )}

        {phase === 'slow' && (
          <>
            <Button onPress={onManualCheck} icon="refresh">
              Check again
            </Button>
            <Pressable
              onPress={() => r.replace('/(tabs-client)')}
              style={styles.secondary}
            >
              <Text style={[styles.secondaryText, { color: C.muted }]}>
                I’ll check later
              </Text>
            </Pressable>
          </>
        )}

        {(phase === 'failed' || phase === 'expired') && (
          <>
            <Button onPress={onRetry} icon="arrow-forward">
              Try a new payment
            </Button>
            <Pressable
              onPress={() => r.replace('/(tabs-client)')}
              style={styles.secondary}
            >
              <Text style={[styles.secondaryText, { color: C.muted }]}>
                Back to home
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 12 },

  hero: { alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 24 },
  heroRing: {
    width: 76, height: 76, borderRadius: 38,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center',
    marginBottom: 6,
  },
  heroTitle: {
    fontSize: 20, fontWeight: '800',
    letterSpacing: -0.5, textAlign: 'center',
  },
  heroSub: {
    fontSize: 12.5, lineHeight: 17.5, fontWeight: '500',
    textAlign: 'center', maxWidth: 300, paddingHorizontal: 8,
  },

  timeline: {
    padding: 16, gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
  },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepDot: {
    width: 26, height: 26, borderRadius: 13,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center',
  },
  stepInner: { width: 6, height: 6, borderRadius: 3 },
  stepPulse: { width: 8, height: 8, borderRadius: 4 },
  stepLabel: { fontSize: 13.5, fontWeight: '800', letterSpacing: -0.2 },
  stepCaption: { fontSize: 11, fontWeight: '600', marginTop: 1 },

  note: {
    flexDirection: 'row', alignItems: 'flex-start',
    gap: 8, padding: 12, borderWidth: StyleSheet.hairlineWidth,
  },
  noteText: { flex: 1, fontSize: 11.5, lineHeight: 15.5, fontWeight: '600' },

  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingTop: 14, paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  secondary: { alignItems: 'center', paddingVertical: 8 },
  secondaryText: { fontSize: 12.5, fontWeight: '700' },
});