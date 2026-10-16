// app/job/[id]/payment-success.js
import React, { useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppHeader from '../../../src/components/AppHeader';
import { Button } from '../../../src/components/ui';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import { withAlpha } from '../../../src/lib/color';

export default function PaymentSuccess() {
  const { id: jobId } = useLocalSearchParams();
  const r = useRouter();
  const { colors: C, radius, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();

  const goToJob = useCallback(() => {
    r.replace(`/job/${jobId}`);
  }, [r, jobId]);

  const goHome = useCallback(() => {
    r.replace('/(tabs-client)');
  }, [r]);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Payment confirmed" subtitle="ESCROW" showBack />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 160 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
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
            Funds are in escrow
          </Text>
          <Text style={[styles.heroSub, { color: C.muted }]}>
            The professional has been notified and can start work. You’ll be
            asked to approve before any funds are released.
          </Text>
        </View>

        {/* What happens next */}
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

          <Row C={C} icon="construct-outline" title="Professional starts work"
            body="They see the funds are secured and can begin immediately." />
          <Row C={C} icon="camera-outline" title="They submit proof of delivery"
            body="Photos are timestamped and stored as evidence." />
          <Row C={C} icon="checkmark-circle-outline" title="You approve & release"
            body="Funds release to the professional only after you confirm the work is done."
            last />
        </View>
      </ScrollView>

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
        <Button onPress={goToJob} icon="arrow-forward">
          View job
        </Button>
        <Button variant="outline" onPress={goHome}>
          Back to home
        </Button>
      </View>
    </View>
  );
}

function Row({ C, icon, title, body, last }) {
  return (
    <View
      style={[
        styles.row,
        !last && { borderBottomColor: C.border, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}
    >
      <View style={[styles.rowIcon, { backgroundColor: C.surfaceAlt }]}>
        <Ionicons name={icon} size={14} color={C.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.rowTitle, { color: C.text }]}>{title}</Text>
        <Text style={[styles.rowBody, { color: C.muted }]}>{body}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 12 },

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

  card: {
    padding: 16, gap: 4,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.04, shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 }, elevation: 1,
  },
  cardEyebrow: {
    fontSize: 10, fontWeight: '800', letterSpacing: 1.3, marginBottom: 6,
  },
  row: {
    flexDirection: 'row', gap: 12,
    paddingVertical: 12, alignItems: 'flex-start',
  },
  rowIcon: {
    width: 30, height: 30, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  rowTitle: { fontSize: 13.5, fontWeight: '800', letterSpacing: -0.2 },
  rowBody: { fontSize: 11.5, lineHeight: 16, fontWeight: '500' },

  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingTop: 14, paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
});