import React, { useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import AppHeader from '../../src/components/AppHeader';
import { Button } from '../../src/components/ui';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { withAlpha } from '../../src/lib/color';
import { formatMoney } from '../../src/lib/format';
import { typedApi } from '../../src/core/api/client';

const STATE_META = {
  LOCKED: {
    tone: 'info',
    label: 'Funds locked',
    icon: 'lock-closed-outline',
    title: 'Funds are held in escrow',
    body: 'The professional has been paid into escrow. They can start work now.',
    next: 'Waiting for proof of delivery.',
  },
  PROOF_SUBMITTED: {
    tone: 'warning',
    label: 'Proof submitted',
    icon: 'hourglass-outline',
    title: 'Awaiting your review',
    body: 'The professional has submitted proof of delivery. Review the photos and approve to release funds.',
    next: 'Review promptly. Funds remain protected until completion or a dispute is resolved.',
  },
  CONFIRMED: {
    tone: 'success',
    label: 'Completion confirmed',
    icon: 'checkmark-circle-outline',
    title: 'You’ve confirmed completion',
    body: 'Payout to the professional is being processed. Funds release once the bank confirms.',
    next: 'Typically 1–2 business days.',
  },
  RELEASED: {
    tone: 'success',
    label: 'Released',
    icon: 'checkmark-done-outline',
    title: 'Funds released',
    body: 'The escrow has been settled and paid out to the professional.',
    next: null,
  },
  DISPUTED: {
    tone: 'danger',
    label: 'Disputed',
    icon: 'warning-outline',
    title: 'Dispute open',
    body: 'Funds are held until our team resolves this dispute. You’ll be notified of the outcome.',
    next: 'Contact support if you need to add evidence.',
  },
};

const TONE_COLOR = (C, tone) =>
  ({
    info: C.info,
    warning: C.warning,
    success: C.success,
    danger: C.danger,
    muted: C.muted,
  })[tone] || C.muted;

const TIMELINE = [
  { key: 'funded', label: 'Funded', caption: 'Client paid into escrow' },
  { key: 'proof', label: 'Proof submitted', caption: 'Professional uploaded evidence' },
  { key: 'confirmed', label: 'Completion confirmed', caption: 'Client approved the work' },
  { key: 'released', label: 'Payout released', caption: 'Funds settled to pro' },
];

function currentTimelineIndex(status) {
  if (status === 'RELEASED') return 4;
  if (status === 'CONFIRMED') return 3;
  if (status === 'PROOF_SUBMITTED') return 2;
  if (status === 'DISPUTED') return 2;
  return 1; // LOCKED or unknown
}

export default function EscrowScreen() {

  const { id } = useLocalSearchParams();
  const escrowId = Array.isArray(id) ? id[0] : id;

  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();

  const q = useQuery({
    queryKey: ['escrow', escrowId],
    queryFn: () => typedApi.escrow.get(escrowId),
    enabled: !!escrowId,
  });

  const confirm = useMutation({
    mutationFn: () => typedApi.escrow.confirm(escrowId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['escrow', escrowId] });
      qc.invalidateQueries({ queryKey: ['jobs', q.data?.jobId] });
      Alert.alert(
        'Completion confirmed',
        'The job is marked complete. Funds remain protected until payout settlement is verified.',
      );
    },
    onError: (error) =>
      Alert.alert(
        'Could not confirm completion',
        error?.message || 'Please try again.',
      ),
  });

  const e = q.data;
  const status = String(e?.status || '').toUpperCase();
  const meta = STATE_META[status] || STATE_META.LOCKED;
  const toneColor = TONE_COLOR(C, meta.tone);

  const amount = useMemo(
    () => formatMoney(Number(e?.amountCents ?? 0) / 100),
    [e?.amountCents],
  );

  const proofs = e?.proofs || [];
  const jobId = e?.jobId;

  const onConfirm = useCallback(() => {
    Alert.alert(
      'Confirm the work is complete?',
      'Funds will be released to the professional after your bank confirms settlement. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm & release',
          style: 'destructive',
          onPress: () => confirm.mutate(),
        },
      ],
    );
  }, [confirm]);

  /* ── Loading ── */
  if (q.isLoading && !e) {
    return (
      <View style={[styles.root, { backgroundColor: C.bg }]}>
        <AppHeader title="Escrow" subtitle="PROTECTED PAYMENT" showBack />
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
          <Text style={[styles.centerSub, { color: C.muted }]}>
            Loading escrow…
          </Text>
        </View>
      </View>
    );
  }

  /* ── Error / not found ── */
  if (q.isError || !e) {
    return (
      <View style={[styles.root, { backgroundColor: C.bg }]}>
        <AppHeader title="Escrow" subtitle="PROTECTED PAYMENT" showBack />
        <View style={styles.center}>
          <View style={[styles.centerIcon, { backgroundColor: C.surfaceAlt }]}>
            <Ionicons name="cloud-offline-outline" size={26} color={C.muted} />
          </View>
          <Text style={[styles.centerTitle, { color: C.text }]}>
            Escrow unavailable
          </Text>
          <Text style={[styles.centerSub, { color: C.muted }]}>
            {q.isError
              ? 'Check your connection and try again.'
              : 'This escrow could not be found.'}
          </Text>
          {q.isError && (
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
              <Text style={[styles.retryText, { color: C.primary }]}>
                Try again
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  const idx = currentTimelineIndex(status);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Escrow" subtitle="PROTECTED PAYMENT" showBack />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 180 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Hero: amount + status pill ── */}
        <View style={styles.hero}>
          <View
            style={[
              styles.heroRing,
              {
                backgroundColor: withAlpha(toneColor, isDark ? 0.14 : 0.10),
                borderColor: withAlpha(toneColor, 0.28),
              },
            ]}
          >
            <Ionicons name={meta.icon} size={28} color={toneColor} />
          </View>

          <Text style={[styles.heroEyebrow, { color: C.muted }]}>
            HELD IN ESCROW
          </Text>
          <Text style={[styles.heroAmount, { color: C.text }]}>{amount}</Text>

          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: withAlpha(toneColor, isDark ? 0.18 : 0.10),
                borderColor: withAlpha(toneColor, 0.30),
              },
            ]}
          >
            <View style={[styles.statusDot, { backgroundColor: toneColor }]} />
            <Text style={[styles.statusText, { color: toneColor }]}>
              {meta.label.toUpperCase()}
            </Text>
          </View>
        </View>

        {/* ── Lifecycle timeline ── */}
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
            ESCROW LIFECYCLE
          </Text>

          {TIMELINE.map((step, i) => {
            const done = i < idx - 1;
            const active = i === idx - 1;
            const stepColor = done
              ? C.success
              : active
              ? toneColor
              : C.faint;

            return (
              <View key={step.key} style={styles.tlRow}>
                <View style={styles.tlDotCol}>
                  <View
                    style={[
                      styles.tlDot,
                      {
                        backgroundColor: withAlpha(
                          stepColor,
                          done || active ? (isDark ? 0.20 : 0.12) : 0.06,
                        ),
                        borderColor: withAlpha(
                          stepColor,
                          done || active ? 0.36 : 0.16,
                        ),
                      },
                    ]}
                  >
                    {done ? (
                      <Ionicons name="checkmark" size={11} color={stepColor} />
                    ) : (
                      <View
                        style={[styles.tlInner, { backgroundColor: stepColor }]}
                      />
                    )}
                  </View>
                  {i < TIMELINE.length - 1 && (
                    <View
                      style={[
                        styles.tlConnector,
                        { backgroundColor: done ? C.success : C.border },
                      ]}
                    />
                  )}
                </View>
                <View style={styles.tlContent}>
                  <Text
                    style={[
                      styles.tlTitle,
                      {
                        color: done || active ? C.text : C.muted,
                        fontWeight: active ? '800' : '700',
                      },
                    ]}
                  >
                    {step.label}
                  </Text>
                  <Text style={[styles.tlCaption, { color: C.muted }]}>
                    {step.caption}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* ── State card ── */}
        <View
          style={[
            styles.stateCard,
            {
              backgroundColor: C.surface,
              borderColor: withAlpha(toneColor, 0.28),
              borderRadius: radius.xl,
              marginTop: 12,
            },
          ]}
        >
          <View style={styles.stateHead}>
            <View
              style={[
                styles.stateIcon,
                {
                  backgroundColor: withAlpha(toneColor, isDark ? 0.18 : 0.10),
                  borderRadius: radius.md,
                },
              ]}
            >
              <Ionicons name={meta.icon} size={18} color={toneColor} />
            </View>
            <Text style={[styles.stateTitle, { color: C.text }]}>
              {meta.title}
            </Text>
          </View>

          <Text style={[styles.stateBody, { color: C.muted }]}>
            {meta.body}
          </Text>

          {!!meta.next && (
            <View
              style={[
                styles.nextRow,
                {
                  borderTopColor: C.border,
                  borderTopWidth: StyleSheet.hairlineWidth,
                },
              ]}
            >
              <Ionicons name="arrow-forward" size={12} color={C.muted} />
              <Text style={[styles.nextText, { color: C.muted }]}>
                {meta.next}
              </Text>
            </View>
          )}
        </View>

        {/* ── Proof strip ── */}
        {proofs.length > 0 && (
          <View
            style={[
              styles.proofCard,
              {
                backgroundColor: C.surface,
                borderColor: C.border,
                borderRadius: radius.xl,
                marginTop: 12,
              },
            ]}
          >
            <View style={styles.proofHead}>
              <Text style={[styles.cardEyebrow, { color: C.muted }]}>
                PROOF OF DELIVERY
              </Text>
              <Text style={[styles.proofCount, { color: C.muted }]}>
                {proofs.length} {proofs.length === 1 ? 'photo' : 'photos'}
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.proofRow}
            >
              {proofs.slice(0, 8).map((p) => (
                <View
                  key={p.id}
                  style={[
                    styles.proofThumb,
                    { borderColor: C.border, backgroundColor: C.surfaceAlt },
                  ]}
                >
                  <Image source={{ uri: p.url }} style={styles.proofImg} />
                </View>
              ))}
              {proofs.length > 8 && (
                <View
                  style={[
                    styles.proofMore,
                    { backgroundColor: C.surfaceAlt, borderColor: C.border },
                  ]}
                >
                  <Text style={[styles.proofMoreText, { color: C.muted }]}>
                    +{proofs.length - 8}
                  </Text>
                </View>
              )}
            </ScrollView>
          </View>
        )}

        {/* ── Job reference ── */}
        {!!jobId && (
          <Pressable
            onPress={() => router.push(`/job/${jobId}`)}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.jobRow,
              {
                backgroundColor: C.surface,
                borderColor: C.border,
                borderRadius: radius.lg,
                marginTop: 12,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            <View style={styles.jobIcon}>
              <Ionicons name="briefcase-outline" size={16} color={C.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.jobEyebrow, { color: C.muted }]}>
                RELATED JOB
              </Text>
              <Text
                style={[styles.jobTitle, { color: C.text }]}
                numberOfLines={1}
              >
                {e.job?.title || 'View job'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={C.muted} />
          </Pressable>
        )}

        {/* ── Secondary: Open dispute (only when funds are still held) ── */}
        {['LOCKED', 'PROOF_SUBMITTED', 'CONFIRMED'].includes(status) && (
          <Pressable
            onPress={() =>
              router.push(`/dispute/open?jobId=${encodeURIComponent(jobId || '')}`)
            }
            accessibilityRole="button"
            accessibilityLabel="Open a dispute"
            style={({ pressed }) => [
              styles.disputeRow,
              {
                borderColor: C.border,
                borderRadius: radius.lg,
                marginTop: 12,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons name="warning-outline" size={15} color={C.muted} />
            <Text style={[styles.disputeText, { color: C.muted }]}>
              Open a dispute
            </Text>
          </Pressable>
        )}
      </ScrollView>

      {/* ── Sticky primary action (only when there IS an action) ── */}
      {status === 'PROOF_SUBMITTED' && (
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
            onPress={onConfirm}
            loading={confirm.isPending}
            icon="checkmark"
          >
            Confirm & release funds
          </Button>
        </View>
      )}

      {status === 'LOCKED' && (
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
            onPress={() =>
              router.push({
                pathname: '/job/[id]/proof',
                params: { id: String(jobId || '') },
              })
            }
            icon="cloud-upload-outline"
          >
            Submit proof of delivery
          </Button>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 12 },

  /* Hero */
  hero: { alignItems: 'center', gap: 6, marginTop: 6, marginBottom: 22 },
  heroRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  heroAmount: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -1.2,
    marginTop: 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 8,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },

  /* Card shell */
  card: {
    padding: 16,
    gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  cardEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
  },

  /* Timeline */
  tlRow: { flexDirection: 'row', gap: 12 },
  tlDotCol: { alignItems: 'center', width: 26 },
  tlDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tlInner: { width: 6, height: 6, borderRadius: 3 },
  tlConnector: { flex: 1, width: 1.5, marginVertical: 3, borderRadius: 1 },
  tlContent: { flex: 1, paddingTop: 2, paddingBottom: 12, gap: 2 },
  tlTitle: { fontSize: 13.5, letterSpacing: -0.2, lineHeight: 18 },
  tlCaption: { fontSize: 11, fontWeight: '500', lineHeight: 15 },

  /* State card */
  stateCard: {
    padding: 16,
    gap: 12,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  stateHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stateIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateTitle: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 19,
  },
  stateBody: {
    fontSize: 12.5,
    lineHeight: 17.5,
    fontWeight: '500',
  },
  nextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 12,
    marginTop: 2,
  },
  nextText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 15.5,
    fontWeight: '600',
  },

  /* Proof strip */
  proofCard: {
    padding: 14,
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  proofHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  proofCount: {
    fontSize: 11,
    fontWeight: '700',
  },
  proofRow: { gap: 8 },
  proofThumb: {
    width: 76,
    height: 76,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  proofImg: { width: '100%', height: '100%' },
  proofMore: {
    width: 76,
    height: 76,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proofMoreText: {
    fontSize: 13,
    fontWeight: '800',
  },

  /* Job reference */
  jobRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  jobIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(128,128,128,0.12)',
  },
  jobEyebrow: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  jobTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },

  /* Dispute row */
  disputeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderWidth: StyleSheet.hairlineWidth,
  },
  disputeText: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: -0.1,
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
  centerSub: {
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