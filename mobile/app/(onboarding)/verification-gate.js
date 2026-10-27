import React, { useState, useCallback } from 'react';
import {
  View, Text, Pressable, StyleSheet, ScrollView, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAppTheme } from '../../src/theme/ThemeProvider';
import { Button, Stepper } from '../../src/components/ui';
import { withAlpha } from '../../src/lib/color';

const REQUIREMENTS = [
  {
    icon: 'card-outline',
    title: 'Government ID',
    desc: 'Passport, driver’s license, or national ID.',
  },
  {
    icon: 'person-circle-outline',
    title: 'Selfie match',
    desc: 'A quick liveness check to confirm it’s you.',
  },
  {
    icon: 'shield-checkmark-outline',
    title: 'Secure review',
    desc: 'Encrypted and typically approved in minutes.',
  },
];

const BENEFITS = [
  'Move jobs into escrow',
  'Receive payouts to your bank',
  'Unlock higher job limits',
];

export default function Gate() {
  const { colors: C, radius, isDark } = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(false);
  const [skipping, setSkipping] = useState(false);

  const startVerification = useCallback(() => {
    if (loading || skipping) return;
    setLoading(true);
    setTimeout(() => {
      router.push('/(onboarding)/verify/identity-check');
      setLoading(false);
    }, 60);
  }, [loading, skipping, router]);

  const skip = useCallback(() => {
    if (loading || skipping) return;
    setSkipping(true);
    router.replace('/(onboarding)/welcome');
  }, [loading, skipping, router]);

  const busy = loading || skipping;

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 180 },
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Progress */}
        <View style={{ marginBottom: 28 }}>
          <Stepper current={2} total={2} />
        </View>

        {/* Header */}
        <View style={styles.header}>
          <Text style={[styles.title, { color: C.text }]}>
            Verify your identity
          </Text>
          <Text style={[styles.subtitle, { color: C.muted }]}>
            Required before money can move through the platform.
          </Text>
        </View>

        {/* Benefits card */}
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
          <View style={styles.cardHeader}>
            <View
              style={[
                styles.cardIcon,
                {
                  backgroundColor: withAlpha(C.primary, isDark ? 0.20 : 0.10),
                  borderRadius: radius.md,
                },
              ]}
            >
              <Ionicons name="lock-closed" size={18} color={C.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.cardTitle, { color: C.text }]}>
                What this unlocks
              </Text>
              <Text style={[styles.cardSub, { color: C.muted }]}>
                Takes about 2 minutes.
              </Text>
            </View>
          </View>

          <View style={styles.list}>
            {BENEFITS.map((b) => (
              <View key={b} style={styles.listRow}>
                <Ionicons name="checkmark-circle" size={15} color={C.primary} />
                <Text style={[styles.listText, { color: C.textSecondary }]}>
                  {b}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Requirements card */}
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
          <Text style={[styles.sectionLabel, { color: C.muted }]}>
            WHAT YOU’LL NEED
          </Text>

          <View style={{ gap: 12, marginTop: 4 }}>
            {REQUIREMENTS.map((r) => (
              <View key={r.title} style={styles.reqRow}>
                <View
                  style={[
                    styles.reqIcon,
                    { backgroundColor: C.surfaceAlt, borderRadius: radius.md },
                  ]}
                >
                  <Ionicons name={r.icon} size={16} color={C.primary} />
                </View>
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={[styles.reqTitle, { color: C.text }]}>
                    {r.title}
                  </Text>
                  <Text style={[styles.reqDesc, { color: C.muted }]}>
                    {r.desc}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Skip note */}
        <View
          style={[
            styles.skipNote,
            {
              backgroundColor: withAlpha(C.warning, isDark ? 0.10 : 0.07),
              borderColor: withAlpha(C.warning, 0.22),
              borderRadius: radius.md,
            },
          ]}
        >
          <Ionicons name="information-circle" size={15} color={C.warning} />
          <Text style={[styles.skipNoteText, { color: C.warning }]}>
            You can browse and message for now. Posting jobs and receiving
            payouts require verification.
          </Text>
        </View>

        {/* Trust strip */}
        <View style={styles.trustRow}>
          <Ionicons name="shield-checkmark" size={13} color={C.faint} />
          <Text style={[styles.trustText, { color: C.faint }]}>
            Bank-grade encryption. Identity documents may be stored securely for verification and legal retention requirements.
          </Text>
        </View>
      </ScrollView>

      {/* Sticky CTA */}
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
          onPress={startVerification}
          disabled={busy}
          loading={loading}
          icon="arrow-forward"
        >
          Start verification
        </Button>

        <Pressable
          onPress={skip}
          disabled={busy}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          style={({ pressed }) => [
            styles.skipBtn,
            { opacity: pressed || skipping ? 0.6 : 1 },
          ]}
        >
          {skipping ? (
            <ActivityIndicator size="small" color={C.muted} />
          ) : (
            <Text style={[styles.skipText, { color: C.muted }]}>
              Skip for now
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20 },

  header: { gap: 8, marginBottom: 24 },
  title: {
    fontSize: 28, fontWeight: '800',
    letterSpacing: -0.8, lineHeight: 32,
  },
  subtitle: {
    fontSize: 12.5, fontWeight: '500',
    lineHeight: 18, maxWidth: 320,
  },

  card: {
    padding: 16, gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardIcon: {
    width: 40, height: 40,
    alignItems: 'center', justifyContent: 'center',
  },
  cardTitle: { fontSize: 14.5, fontWeight: '800', letterSpacing: -0.2 },
  cardSub: { fontSize: 12, fontWeight: '600' },

  list: { gap: 8, marginTop: 2 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  listText: { fontSize: 12.5, fontWeight: '600' },

  sectionLabel: {
    fontSize: 10, fontWeight: '800', letterSpacing: 1.4,
  },

  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reqIcon: {
    width: 36, height: 36,
    alignItems: 'center', justifyContent: 'center',
  },
  reqTitle: { fontSize: 13, fontWeight: '700' },
  reqDesc: { fontSize: 11.5, lineHeight: 15 },

  skipNote: {
    flexDirection: 'row', alignItems: 'flex-start',
    gap: 8, padding: 12, marginTop: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  skipNoteText: { flex: 1, fontSize: 11.5, lineHeight: 16, fontWeight: '600' },

  trustRow: {
    flexDirection: 'row', alignItems: 'center',
    gap: 6, paddingHorizontal: 4, marginTop: 14,
  },
  trustText: { flex: 1, fontSize: 11, lineHeight: 15 },

  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingTop: 14, paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  skipBtn: { paddingVertical: 12, alignItems: 'center' },
  skipText: { fontSize: 12.5, fontWeight: '700' },
});