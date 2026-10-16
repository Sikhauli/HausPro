import React, { useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppHeader from '../../../src/components/AppHeader';
import { Button } from '../../../src/components/ui';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import { withAlpha } from '../../../src/lib/color';
import { formatMoney } from '../../../src/lib/format';

export default function QuoteSubmitted() {
  const { id: jobId, amount, message, jobTitle, clientName } = useLocalSearchParams();
  const r = useRouter();
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();

  const safeTitle = String(jobTitle || 'this job');
  const safeClient = String(clientName || 'the client');
  const amountCents = Number(amount || 0);
  const previewAmount = amountCents > 0 ? formatMoney(amountCents / 100) : '—';
  const previewMessage = String(message || '').trim();

  const goToBoard = useCallback(() => {
    r.replace('/(tabs-pro)/jobs-board');
  }, [r]);

  const goToBids = useCallback(() => {
    r.replace('/(tabs-pro)/my-bids');
  }, [r]);

  const goToJob = useCallback(() => {
    if (!jobId) return goToBoard();
    r.replace(`/job/${jobId}`);
  }, [r, jobId, goToBoard]);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Quote submitted" subtitle="PROPOSAL" showBack />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 180 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Success hero ── */}
        <View style={styles.hero}>
          <View
            style={[
              styles.heroRing,
              {
                backgroundColor: withAlpha(C.success, isDark ? 0.14 : 0.10),
                borderColor: withAlpha(C.success, 0.28),
              },
            ]}
          >
            <View style={[styles.heroInner, { backgroundColor: C.success }]}>
              <Ionicons name="checkmark" size={28} color="#fff" />
            </View>
          </View>

          <Text style={[styles.heroTitle, { color: C.text }]}>
            Your quote is in
          </Text>
          <Text style={[styles.heroSub, { color: C.muted }]}>
            Sent to {safeClient} for {safeTitle}. You’ll be notified the moment
            they respond.
          </Text>
        </View>

        {/* ── Your bid summary ── */}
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
          <Text style={[styles.cardEyebrow, { color: C.muted }]}>YOUR BID</Text>

          <View style={styles.bidRow}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.bidEyebrow, { color: C.muted }]}>FOR JOB</Text>
              <Text
                style={[styles.bidJobTitle, { color: C.text }]}
                numberOfLines={2}
              >
                {safeTitle}
              </Text>
            </View>
            <View style={styles.bidAmountBlock}>
              <Text style={[styles.bidEyebrow, { color: C.muted }]}>QUOTE</Text>
              <Text style={[styles.bidAmount, { color: C.text }]}>
                {previewAmount}
              </Text>
            </View>
          </View>

          {!!previewMessage && (
            <View
              style={[
                styles.messageRow,
                { borderTopColor: C.border, borderTopWidth: StyleSheet.hairlineWidth },
              ]}
            >
              <Ionicons
                name="chatbubble-outline"
                size={13}
                color={C.muted}
                style={{ marginTop: 3 }}
              />
              <Text
                style={[styles.messagePreview, { color: C.muted }]}
                numberOfLines={3}
              >
                {previewMessage}
              </Text>
            </View>
          )}
        </View>

        {/* ── What happens next ── */}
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
          <Text style={[styles.cardEyebrow, { color: C.muted }]}>
            WHAT HAPPENS NEXT
          </Text>

          <TimelineRow
            C={C}
            isDark={isDark}
            icon="checkmark-circle"
            title="Quote sent"
            caption="Just now"
            state="done"
          />
          <TimelineRow
            C={C}
            isDark={isDark}
            icon="eye-outline"
            title={`${safeClient} reviews your proposal`}
            caption="Usually within 24 hours"
            state="active"
          />
          <TimelineRow
            C={C}
            isDark={isDark}
            icon="notifications-outline"
            title="You’re notified either way"
            caption="Accepted or not — you’ll know"
            state="pending"
            isLast
          />
        </View>

        {/* ── Secondary actions ── */}
        <View style={styles.secondaryRow}>
          <Pressable
            onPress={goToJob}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.secondaryBtn,
              {
                borderColor: C.border,
                borderRadius: radius.md,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons name="briefcase-outline" size={15} color={C.text} />
            <Text style={[styles.secondaryText, { color: C.text }]}>
              View job
            </Text>
          </Pressable>

          <Pressable
            onPress={goToBids}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.secondaryBtn,
              {
                borderColor: C.border,
                borderRadius: radius.md,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons name="pricetags-outline" size={15} color={C.text} />
            <Text style={[styles.secondaryText, { color: C.text }]}>
              My bids
            </Text>
          </Pressable>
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
        <Button onPress={goToBoard} icon="arrow-forward">
          Browse more jobs
        </Button>
      </View>
    </View>
  );
}

/* ── Timeline row ── */
function TimelineRow({ C, isDark, icon, title, caption, state, isLast }) {
  const tone =
    state === 'done' ? C.success : state === 'active' ? C.primary : C.muted;
  const bg = withAlpha(tone, state === 'pending' ? 0.08 : isDark ? 0.18 : 0.10);

  return (
    <View style={styles.tlRow}>
      <View style={styles.tlDotCol}>
        <View
          style={[
            styles.tlDot,
            {
              backgroundColor: bg,
              borderColor: withAlpha(tone, state === 'pending' ? 0.2 : 0.32),
            },
          ]}
        >
          <Ionicons name={icon} size={13} color={tone} />
        </View>
        {!isLast && (
          <View
            style={[
              styles.tlConnector,
              { backgroundColor: state === 'done' ? C.success : C.border },
            ]}
          />
        )}
      </View>
      <View style={styles.tlContent}>
        <Text
          style={[
            styles.tlTitle,
            { color: state === 'pending' ? C.muted : C.text },
          ]}
        >
          {title}
        </Text>
        <Text style={[styles.tlCaption, { color: C.muted }]}>{caption}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 12 },

  /* Hero */
  hero: { alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 24 },
  heroRing: {
    width: 88, height: 88, borderRadius: 44,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center',
    marginBottom: 6,
  },
  heroInner: {
    width: 60, height: 60, borderRadius: 30,
    alignItems: 'center', justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 22, fontWeight: '800',
    letterSpacing: -0.6, textAlign: 'center',
  },
  heroSub: {
    fontSize: 13, lineHeight: 18, fontWeight: '500',
    textAlign: 'center', maxWidth: 320, paddingHorizontal: 8,
  },

  /* Card */
  card: {
    padding: 16, gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.04, shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 }, elevation: 1,
  },
  cardEyebrow: {
    fontSize: 10, fontWeight: '800', letterSpacing: 1.3,
  },

  /* Bid summary */
  bidRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  bidEyebrow: {
    fontSize: 9.5, fontWeight: '800', letterSpacing: 1.2,
  },
  bidJobTitle: {
    fontSize: 15, fontWeight: '800',
    letterSpacing: -0.3, lineHeight: 20,
  },
  bidAmountBlock: { alignItems: 'flex-end', gap: 3 },
  bidAmount: {
    fontSize: 20, fontWeight: '800', letterSpacing: -0.5,
  },

  /* Message preview */
  messageRow: {
    flexDirection: 'row', gap: 8,
    paddingTop: 12, marginTop: 4,
    alignItems: 'flex-start',
  },
  messagePreview: {
    flex: 1, fontSize: 12, lineHeight: 16.5, fontWeight: '500',
  },

  /* Timeline */
  tlRow: { flexDirection: 'row', gap: 12 },
  tlDotCol: { alignItems: 'center', width: 26 },
  tlDot: {
    width: 26, height: 26, borderRadius: 13,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center',
  },
  tlConnector: { flex: 1, width: 1.5, marginVertical: 4, borderRadius: 1 },
  tlContent: { flex: 1, paddingTop: 2, paddingBottom: 14, gap: 2 },
  tlTitle: { fontSize: 13.5, fontWeight: '800', letterSpacing: -0.2 },
  tlCaption: { fontSize: 11, fontWeight: '600' },

  /* Secondary actions */
  secondaryRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  secondaryBtn: {
    flex: 1, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingVertical: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  secondaryText: {
    fontSize: 12.5, fontWeight: '800', letterSpacing: -0.1,
  },

  /* Sticky CTA */
  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingTop: 14, paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});