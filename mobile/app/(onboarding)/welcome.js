import React, { useState, useCallback, useMemo } from 'react';
import {
  View, Text, Pressable, StyleSheet, ScrollView, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAppTheme } from '../../src/theme/ThemeProvider';
import { useAuth } from '../../src/providers/AuthProvider';
import { Button, StatusPill } from '../../src/components/ui';
import { withAlpha } from '../../src/lib/color';

/* ── status → presentation ── */
const STATUS_MAP = {
  approved: {
    label: 'Verified',
    icon: 'shield-checkmark',
    tone: 'success',
    blurb: 'You’re cleared for escrow payments and payouts.',
  },
  pending: {
    label: 'Under review',
    icon: 'time-outline',
    tone: 'warning',
    blurb: 'Usually reviewed within a few minutes. We’ll notify you.',
  },
  in_review: {
    label: 'Under review',
    icon: 'time-outline',
    tone: 'warning',
    blurb: 'Usually reviewed within a few minutes. We’ll notify you.',
  },
  rejected: {
    label: 'Action needed',
    icon: 'alert-circle',
    tone: 'danger',
    blurb: 'We couldn’t verify your documents. Retry from settings.',
  },
  unverified: {
    label: 'Not verified',
    icon: 'information-circle-outline',
    tone: 'info',
    blurb: 'You can explore the app. Verification unlocks payments.',
  },
};

function resolveStatus(v) {
  const key = (v || 'pending').toLowerCase();
  return STATUS_MAP[key] || STATUS_MAP.pending;
}

const ROLE_HOME = {
  client: {
    icon: 'briefcase-outline',
    title: 'Client workspace',
    tips: ['Post your first job', 'Compare verified quotes', 'Pay through escrow'],
  },
  pro: {
    icon: 'construct-outline',
    title: 'Pro workspace',
    tips: ['Browse jobs near you', 'Send your first bid', 'Get paid weekly'],
  },
};

export default function Welcome() {
  const { colors: C, radius, isDark } = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile, user } = useAuth();

  const [loading, setLoading] = useState(false);

  const status = useMemo(
    () => resolveStatus(profile?.verification_status),
    [profile?.verification_status],
  );
  const role = user?.role === 'pro' ? 'pro' : 'client';
  const home = useMemo(() => ROLE_HOME[role], [role]);
  const homeRoute = role === 'pro' ? '/(tabs-pro)' : '/(tabs-client)';

  const toneColor = useMemo(
    () => ({
      success: C.success,
      warning: C.warning,
      danger: C.danger,
      info: C.info,
    }[status.tone]),
    [status.tone, C],
  );

  const openHaus = useCallback(() => {
    if (loading) return;
    setLoading(true);
    setTimeout(() => {
      router.replace(homeRoute);
      setLoading(false);
    }, 60);
  }, [loading, homeRoute, router]);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 180 },
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* ── Celebration mark ── */}
        <View style={styles.hero}>
          <View
            style={[
              styles.heroMark,
              {
                backgroundColor: withAlpha(C.primary, isDark ? 0.20 : 0.10),
                borderRadius: 999,
              },
            ]}
          >
            <Ionicons name="sparkles" size={26} color={C.primary} />
          </View>
          <Text style={[styles.title, { color: C.text }]}>You’re in.</Text>
          <Text style={[styles.subtitle, { color: C.muted }]}>
            Haus keeps the service workflow and payment state visible from
            request to completion.
          </Text>
        </View>

        {/* ── Verification status card ── */}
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
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusIcon,
                {
                  backgroundColor: withAlpha(toneColor, isDark ? 0.18 : 0.10),
                  borderRadius: radius.md,
                },
              ]}
            >
              <Ionicons name={status.icon} size={18} color={toneColor} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.statusLabel, { color: C.muted }]}>
                VERIFICATION STATUS
              </Text>
              <Text style={[styles.statusValue, { color: C.text }]}>
                {status.label}
              </Text>
            </View>
            <StatusPill tone={status.tone} label={status.tone} />
          </View>

          <Text style={[styles.statusBlurb, { color: C.muted }]}>
            {status.blurb}
          </Text>
        </View>

        {/* ── Workspace card ── */}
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
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusIcon,
                {
                  backgroundColor: withAlpha(C.primary, isDark ? 0.18 : 0.10),
                  borderRadius: radius.md,
                },
              ]}
            >
              <Ionicons name={home.icon} size={18} color={C.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.statusLabel, { color: C.muted }]}>
                YOUR WORKSPACE
              </Text>
              <Text style={[styles.statusValue, { color: C.text }]}>
                {home.title}
              </Text>
            </View>
          </View>

          <View style={{ gap: 8, marginTop: 4 }}>
            {home.tips.map((t) => (
              <View key={t} style={styles.tipRow}>
                <Ionicons
                  name="arrow-forward-circle"
                  size={14}
                  color={C.primary}
                />
                <Text style={[styles.tipText, { color: C.textSecondary }]}>
                  {t}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* ── Trust strip ── */}
        <View style={styles.trustRow}>
          <Ionicons name="lock-closed" size={12} color={C.faint} />
          <Text style={[styles.trustText, { color: C.faint }]}>
            Your documents and payments stay encrypted end-to-end.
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
          onPress={openHaus}
          disabled={loading}
          loading={loading}
          icon="arrow-forward"
        >
          Open Haus
        </Button>
        <Text style={[styles.ctaHelper, { color: C.muted }]}>
          You can update verification anytime from Settings.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20 },

  /* Hero */
  hero: {
    alignItems: 'center',
    gap: 12,
    marginBottom: 32,
  },
  heroMark: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.9,
    lineHeight: 36,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    lineHeight: 18,
    textAlign: 'center',
    maxWidth: 300,
  },

  /* Cards */
  card: {
    padding: 16, gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusIcon: {
    width: 40, height: 40,
    alignItems: 'center', justifyContent: 'center',
  },
  statusLabel: {
    fontSize: 10, fontWeight: '800', letterSpacing: 1.4,
  },
  statusValue: {
    fontSize: 14.5, fontWeight: '800',
    letterSpacing: -0.2,
  },
  statusBlurb: { fontSize: 12.5, lineHeight: 17.5 },

  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tipText: { fontSize: 12.5, fontWeight: '600' },

  /* Trust */
  trustRow: {
    flexDirection: 'row', alignItems: 'center',
    gap: 6, paddingHorizontal: 4, marginTop: 16,
  },
  trustText: { flex: 1, fontSize: 11, lineHeight: 15 },

  /* CTA */
  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingTop: 14, paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  ctaHelper: {
    fontSize: 11,
    textAlign: 'center',
    marginTop: 10,
    fontWeight: '600',
  },
});