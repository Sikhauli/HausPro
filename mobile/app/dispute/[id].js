import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';

import AppHeader from '../../src/components/AppHeader';
import { Button, StatusPill } from '../../src/components/ui';
import { typedApi } from '../../src/core/api/client';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { withAlpha } from '../../src/lib/color';

/* ── status → presentation ── */
const STATUS_MAP = {
  OPEN: {
    tone: 'danger',
    icon: 'alert-circle',
    label: 'Open',
    blurb: 'A moderator has been assigned. Auto-release is paused.',
  },
  UNDER_REVIEW: {
    tone: 'warning',
    icon: 'time-outline',
    label: 'Under review',
    blurb: 'We’re reviewing the evidence from both parties.',
  },
  RESOLVED_RELEASE: { tone: 'success', icon: 'shield-checkmark', label: 'Resolved — release', blurb: 'The professional payout was confirmed by the provider.' },
  RESOLVED_REFUND: { tone: 'success', icon: 'checkmark-circle-outline', label: 'Resolved — refund', blurb: 'The refund was confirmed by the payment provider.' },
  RESOLVED_CLOSED: { tone: 'neutral', icon: 'checkmark-circle-outline', label: 'Closed without action', blurb: 'The dispute was closed and the prior escrow state restored.' },
};

function resolveStatus(status) {
  const key = String(status || 'OPEN').toUpperCase();
  return { key, ...(STATUS_MAP[key] || STATUS_MAP.OPEN) };
}

export default function DisputeDetail() {
  const { id } = useLocalSearchParams();
  const r = useRouter();
  const { colors: C, radius } = useAppTheme();
  const insets = useSafeAreaInsets();

  const q = useQuery({
    queryKey: ['dispute', id],
    queryFn: () => typedApi.disputes.get(String(id)),
    enabled: !!id,
  });

  const d = q.data;
  const status = useMemo(() => resolveStatus(d?.status), [d?.status]);

  /* ── Loading / Error ── */
  if (q.isLoading) {
    return (
      <View style={[styles.root, { backgroundColor: C.bg }]}>
        <AppHeader title="Dispute" subtitle="Case file" showBack />
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
          <Text style={[styles.centerText, { color: C.muted }]}>
            Loading dispute…
          </Text>
        </View>
      </View>
    );
  }

  if (q.isError || !d) {
    return (
      <View style={[styles.root, { backgroundColor: C.bg }]}>
        <AppHeader title="Dispute" subtitle="Case file" showBack />
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={28} color={C.muted} />
          <Text style={[styles.centerText, { color: C.muted }]}>
            We couldn’t load this dispute.
          </Text>
          <Button variant="outline" onPress={() => q.refetch()}>
            Try again
          </Button>
        </View>
      </View>
    );
  }

  const toneColor = {
    success: C.success, warning: C.warning,
    danger: C.danger, info: C.info, neutral: C.muted,
  }[status.tone];

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader
        title="Dispute"
        subtitle={d.job?.title || 'Job dispute'}
        showBack
      />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 120 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Status banner ── */}
        <View
          style={[
            styles.statusCard,
            {
              backgroundColor: C.surface,
              borderColor: C.border,
              borderRadius: radius.xl,
            },
          ]}
        >
          <View style={styles.statusHead}>
            <View
              style={[
                styles.iconBubble,
                {
                  backgroundColor: withAlpha(toneColor, 0.10),
                  borderRadius: radius.md,
                },
              ]}
            >
              <Ionicons name={status.icon} size={18} color={toneColor} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.eyebrow, { color: C.muted }]}>
                CASE STATUS
              </Text>
              <Text style={[styles.statusLabel, { color: C.text }]}>
                {status.label}
              </Text>
            </View>
            <StatusPill tone={status.tone} label={status.label} />
          </View>

          <Text style={[styles.statusBlurb, { color: C.muted }]}>
            {status.blurb}
          </Text>
        </View>

        {/* ── Detail card ── */}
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
          <Text style={[styles.eyebrow, { color: C.muted }]}>
            REASON
          </Text>
          <Text style={[styles.reason, { color: C.text }]}>
            {d.reason || 'No reason provided.'}
          </Text>

          <View
            style={[
              styles.metaRow,
              { borderTopColor: C.border, borderTopWidth: StyleSheet.hairlineWidth },
            ]}
          >
            <Text style={[styles.metaLabel, { color: C.muted }]}>
              Opened
            </Text>
            <Text style={[styles.metaValue, { color: C.text }]}>
              {formatDateTime(d.createdAt)}
            </Text>
          </View>

          {!!d.updatedAt && d.updatedAt !== d.createdAt && (
            <View style={styles.metaRow}>
              <Text style={[styles.metaLabel, { color: C.muted }]}>
                Last update
              </Text>
              <Text style={[styles.metaValue, { color: C.text }]}>
                {formatDateTime(d.updatedAt)}
              </Text>
            </View>
          )}
        </View>

        {/* ── Resolution card (only when present) ── */}
        {!!d.resolutionNote && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: withAlpha(C.success, 0.06),
                borderColor: withAlpha(C.success, 0.22),
                borderRadius: radius.xl,
                marginTop: 12,
              },
            ]}
          >
            <View style={styles.resolutionHead}>
              <Ionicons
                name="checkmark-circle"
                size={16}
                color={C.success}
              />
              <Text style={[styles.eyebrow, { color: C.success }]}>
                RESOLUTION
              </Text>
            </View>
            <Text style={[styles.resolutionText, { color: C.text }]}>
              {d.resolutionNote}
            </Text>
          </View>
        )}

        {/* ── Help note ── */}
        <View style={styles.helpRow}>
          <Ionicons
            name="information-circle-outline"
            size={13}
            color={C.muted}
          />
          <Text style={[styles.helpText, { color: C.muted }]}>
            Need to add evidence? Reach out from the job detail screen.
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
          variant="outline"
          onPress={() => r.push(`/job/${d.jobId}`)}
          icon="briefcase-outline"
          iconPosition="left"
        >
          View job
        </Button>
      </View>
    </View>
  );
}

/* ── Helpers ── */

function formatDateTime(value) {
  if (!value) return '—';
  try {
    const d = new Date(value);
    return d.toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return '—';
  }
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 12 },

  center: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    gap: 10, padding: 40,
  },
  centerText: { fontSize: 12.5, fontWeight: '600', textAlign: 'center' },

  /* Status card */
  statusCard: {
    padding: 16, gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  statusHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBubble: {
    width: 40, height: 40,
    alignItems: 'center', justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 10, fontWeight: '800', letterSpacing: 1.4,
  },
  statusLabel: {
    fontSize: 14.5, fontWeight: '800', letterSpacing: -0.2,
  },
  statusBlurb: { fontSize: 12.5, lineHeight: 17.5 },

  /* Detail card */
  card: {
    padding: 16, gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  reason: {
    fontSize: 13.5, lineHeight: 19, marginTop: 4,
  },
  metaRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingTop: 10, marginTop: 4,
  },
  metaLabel: { fontSize: 11.5, fontWeight: '600' },
  metaValue: { fontSize: 12.5, fontWeight: '700' },

  /* Resolution */
  resolutionHead: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  resolutionText: {
    fontSize: 13, lineHeight: 18, marginTop: 4,
  },

  /* Help */
  helpRow: {
    flexDirection: 'row', alignItems: 'flex-start',
    gap: 6, paddingHorizontal: 4, marginTop: 16,
  },
  helpText: { flex: 1, fontSize: 11, lineHeight: 15 },

  /* CTA */
  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingTop: 14, paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});