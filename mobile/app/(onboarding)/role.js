import React, { useState, useCallback, useMemo } from 'react';
import {
  View, Text, Pressable, StyleSheet, ScrollView, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { API } from '../../src/lib/api';
import { useAuth } from '../../src/providers/AuthProvider';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { RoleCard, Button } from '../../src/components/ui';
import { withAlpha } from '../../src/lib/color';

const ROLES = [
  {
    key: 'client',
    title: 'Client',
    tagline: 'Hire with confidence.',
    description: 'Post jobs, compare verified quotes, and pay securely with escrow protection.',
    icon: 'briefcase-outline',
    bullets: [
      'Post unlimited jobs',
      'Compare pro quotes',
      'Escrow-protected payments',
    ],
  },
  {
    key: 'pro',
    title: 'Professional',
    tagline: 'Get paid for your craft.',
    description: 'Bid on jobs, deliver proof of work, and receive fast, tracked payouts.',
    icon: 'construct-outline',
    bullets: [
      'Win jobs near you',
      'Upload verified proof',
      'Same-week payouts',
    ],
  },
];

export default function Role() {
  const { colors: C, radius } = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { refreshProfile } = useAuth();

  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(null);
  const [error, setError] = useState('');

  const canContinue = useMemo(() => !!selected && !loading, [selected, loading]);

  const pick = useCallback(
    (role) => {
      if (loading) return;
      setSelected(role);
      setError('');
    },
    [loading],
  );

  const confirm = useCallback(async () => {
    if (!canContinue) return;
    const role = selected;
    setLoading(role);
    setError('');
    try {
      await API.onboarding.setRole(role);
      await refreshProfile();
      await new Promise((r) => setTimeout(r, 0));
      router.replace('/(onboarding)/verification-gate');
    } catch (e) {
      setError(
        e?.userMessage || e?.message || 'Unable to save your role. Please try again.',
      );
    } finally {
      setLoading(null);
    }
  }, [canContinue, selected, refreshProfile, router]);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + 28,
            paddingBottom: insets.bottom + 140,
          },
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* ── Progress ── */}
        <View style={styles.progressRow}>
          <View style={[styles.progressTrack, { backgroundColor: C.border }]}>
            <View
              style={[
                styles.progressFill,
                { backgroundColor: C.primary, width: '50%' },
              ]}
            />
          </View>
          <Text style={[styles.progressText, { color: C.muted }]}>
            Step 1 of 2
          </Text>
        </View>

        {/* ── Header ── */}
        <View style={styles.header}>
          <Text style={[styles.title, { color: C.text }]}>
            How will you use Haus?
          </Text>
          <Text style={[styles.subtitle, { color: C.muted }]}>
            Choose your operating role. You can switch later from settings.
          </Text>
        </View>

        {/* ── Role cards ── */}
        <View style={styles.cards}>
          {ROLES.map((role) => (
            <RoleCard
              key={role.key}
              role={role}
              active={selected === role.key}
              busy={loading === role.key}
              disabled={!!loading}
              onPress={() => pick(role.key)}
            />
          ))}
        </View>

        {/* ── Error ── */}
        {!!error && (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.errorRow,
              {
                backgroundColor: C.dangerSoft,
                borderColor: withAlpha(C.danger, 0.22),
                borderRadius: radius.md,
              },
            ]}
          >
            <Ionicons name="alert-circle" size={14} color={C.danger} />
            <Text style={[styles.errorText, { color: C.danger }]}>{error}</Text>
          </View>
        )}

        {/* ── Helper ── */}
        <Text style={[styles.helper, { color: C.muted }]}>
          You’ll complete identity verification next. It takes about 2 minutes.
        </Text>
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
          onPress={confirm}
          disabled={!canContinue}
          loading={!!loading}
        >
          {selected ? `Continue as ${selected}` : 'Select a role'}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  scrollContent: {
    paddingHorizontal: 20,
  },

  /* Progress */
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 28,
  },
  progressTrack: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  progressText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.2,
  },

  /* Header */
  header: {
    gap: 8,
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.8,
    lineHeight: 32,
  },
  subtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    lineHeight: 18,
    maxWidth: 320,
  },

  /* Cards */
  cards: {
    gap: 12,
  },

  /* Error */
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    marginTop: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorText: { fontSize: 11.5, fontWeight: '600', flex: 1 },

  /* Helper */
  helper: {
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 20,
    lineHeight: 16,
    paddingHorizontal: 12,
  },

  /* CTA bar */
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