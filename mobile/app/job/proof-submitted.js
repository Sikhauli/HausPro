import React, { useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Image,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppHeader from '../../src/components/AppHeader';
import { Button } from '../../src/components/ui';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { withAlpha } from '../../src/lib/color';

export default function ProofSubmitted() {
  const { jobId, jobTitle, clientName, count } = useLocalSearchParams();
  const r = useRouter();
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();

  const safeTitle = String(jobTitle || 'this job');
  const safeClient = String(clientName || 'the client');
  const photoCount = Number(count || 0);

  const goHome = useCallback(() => {
    r.replace('/(tabs-pro)');
  }, [r]);

  const goToJob = useCallback(() => {
    if (!jobId) return goHome();
    r.replace(`/job/${jobId}`);
  }, [r, jobId, goHome]);

  const goToMessages = useCallback(async () => {
    if (!jobId) return r.replace('/chats');
    try {
      const response = await API.jobs.get(String(jobId));
      const job = response?.data;
      if (!job?.clientId) return r.replace('/chats');
      const chatResponse = await API.chats.create(job.clientId, String(jobId));
      if (chatResponse?.data?.id) return r.push(`/chats/${chatResponse.data.id}`);
      r.replace('/chats');
    } catch {
      r.replace('/chats');
    }
  }, [r, jobId]);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Proof submitted" subtitle="ESCROW" showBack />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 160 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Status hero ── */}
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
            <View
              style={[
                styles.heroInner,
                { backgroundColor: C.success },
              ]}
            >
              <Ionicons name="checkmark" size={32} color="#fff" />
            </View>
          </View>

          <Text style={[styles.heroTitle, { color: C.text }]}>
            Proof of delivery sent
          </Text>
          <Text style={[styles.heroSub, { color: C.muted }]}>
            {photoCount > 0
              ? `${photoCount} photo${photoCount === 1 ? '' : 's'} submitted for ${safeTitle}.`
              : `Submitted for ${safeTitle}.`}
            {' '}Waiting on {safeClient} to review.
          </Text>
        </View>

        {/* ── Timeline strip ── */}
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
          <TimelineStep
            C={C}
            radius={radius}
            isDark={isDark}
            icon="cloud-upload-outline"
            label="Submitted"
            caption="Just now"
            state="done"
            isFirst
          />
          <TimelineConnector C={C} done />
          <TimelineStep
            C={C}
            radius={radius}
            isDark={isDark}
            icon="eye-outline"
            label="Client reviews"
            caption="Review pending"
            state="active"
          />
          <TimelineConnector C={C} />
          <TimelineStep
            C={C}
            radius={radius}
            isDark={isDark}
            icon="wallet-outline"
            label="Payout released"
            caption="Escrow → bank"
            state="pending"
          />
        </View>

        {/* ── What happens next ── */}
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
            WHAT HAPPENS NEXT
          </Text>

          <BulletRow
            C={C}
            icon="time-outline"
            title="Ask the client to review"
            body="They can confirm completion or raise a dispute. Funds remain protected while the review is pending."
          />

          <BulletRow
            C={C}
            icon="shield-checkmark-outline"
            title="Funds stay in escrow"
            body="Funds remain protected while the completion review or dispute process is pending."
          />

          <BulletRow
            C={C}
            icon="camera-outline"
            title="Your photos are timestamped"
            body="They're stored as evidence if a dispute is opened. You can't edit them after submission."
            last
          />
        </View>

        {/* ── Secondary actions ── */}
        <View style={styles.secondaryRow}>
          <Pressable
            onPress={goToMessages}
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
            <Ionicons name="chatbubble-ellipses-outline" size={15} color={C.text} />
            <Text style={[styles.secondaryText, { color: C.text }]}>
              Message {safeClient.split(' ')[0]}
            </Text>
          </Pressable>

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
            <Ionicons name="document-text-outline" size={15} color={C.text} />
            <Text style={[styles.secondaryText, { color: C.text }]}>
              View job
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
        <Button onPress={goHome} icon="arrow-forward">
          Back to home
        </Button>
      </View>
    </View>
  );
}

/* ── Timeline step ── */
function TimelineStep({ C, radius, isDark, icon, label, caption, state, isFirst }) {
  const tone =
    state === 'done'
      ? C.success
      : state === 'active'
      ? C.primary
      : C.muted;
  const bg = withAlpha(tone, state === 'pending' ? 0.08 : isDark ? 0.18 : 0.10);

  return (
    <View style={styles.tlStep}>
      <View
        style={[
          styles.tlIcon,
          {
            backgroundColor: bg,
            borderColor: withAlpha(tone, state === 'pending' ? 0.2 : 0.32),
            borderRadius: radius.md,
          },
        ]}
      >
        <Ionicons name={icon} size={16} color={tone} />
      </View>
      <Text style={[styles.tlLabel, { color: state === 'pending' ? C.muted : C.text }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.tlCaption, { color: C.muted }]} numberOfLines={1}>
        {caption}
      </Text>
    </View>
  );
}

function TimelineConnector({ C, done }) {
  return (
    <View
      style={[
        styles.tlConnector,
        { backgroundColor: done ? C.success : C.border },
      ]}
    />
  );
}

/* ── Bullet row ── */
function BulletRow({ C, icon, title, body, last }) {
  return (
    <View
      style={[
        styles.bulletRow,
        !last && { borderBottomColor: C.border, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}
    >
      <View style={[styles.bulletIcon, { backgroundColor: C.surfaceAlt }]}>
        <Ionicons name={icon} size={14} color={C.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.bulletTitle, { color: C.text }]}>{title}</Text>
        <Text style={[styles.bulletBody, { color: C.muted }]}>{body}</Text>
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
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  heroInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  heroSub: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    textAlign: 'center',
    maxWidth: 320,
    paddingHorizontal: 8,
  },

  /* Timeline */
  timeline: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  tlStep: { flex: 1, alignItems: 'center', gap: 6 },
  tlIcon: {
    width: 36,
    height: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tlLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: -0.1,
    textAlign: 'center',
  },
  tlCaption: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
  tlConnector: {
    height: 1.5,
    flex: 0.25,
    marginTop: 18,
    marginHorizontal: -2,
  },

  /* Card */
  card: {
    padding: 16,
    gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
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
  bulletRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 12,
    alignItems: 'flex-start',
  },
  bulletIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bulletTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  bulletBody: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '500',
  },

  /* Secondary actions */
  secondaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  secondaryText: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: -0.1,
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