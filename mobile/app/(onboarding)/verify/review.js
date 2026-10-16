// import React from 'react';import {useRouter} from 'expo-router';import {Screen,Card,Button,TextLabel} from '../../../src/components/ui';import {useAuth} from '../../../src/providers/AuthProvider';
// export default function Review(){const r=useRouter();const {profile}=useAuth();return <Screen scroll contentStyle={{justifyContent:'center',gap:14}}><TextLabel size="xxl" weight="900">Verification submitted</TextLabel><Card><TextLabel weight="800">Status</TextLabel><TextLabel muted>{profile?.verification_status||'pending_review'}</TextLabel><TextLabel muted>Manual review is expected at launch. Do not treat this client state as an approval decision.</TextLabel></Card><Button onPress={()=>r.replace('/(onboarding)/welcome')}>CONTINUE</Button></Screen>}


import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import { useAuth } from '../../../src/providers/AuthProvider';
import { Hero, StickyCTA, TrustLine, styles as S, withAlpha } from '../../../src/components/verify/_kit.js';

const STATUS_PRESENTATION = {
  approved: { label: 'Verified', tone: 'success', icon: 'shield-checkmark', blurb: 'You’re cleared for escrow payments and payouts.' },
  pending: { label: 'Under review', tone: 'warning', icon: 'time-outline', blurb: 'Usually reviewed within a few minutes. We’ll notify you.' },
  pending_review: { label: 'Under review', tone: 'warning', icon: 'time-outline', blurb: 'Usually reviewed within a few minutes. We’ll notify you.' },
  in_review: { label: 'Under review', tone: 'warning', icon: 'time-outline', blurb: 'Usually reviewed within a few minutes. We’ll notify you.' },
  rejected: { label: 'Action needed', tone: 'danger', icon: 'alert-circle', blurb: 'We couldn’t verify your documents. Retry from settings.' },
};

const TIMELINE = [
  { icon: 'card-outline', label: 'ID document', done: true },
  { icon: 'person-circle-outline', label: 'Selfie & liveness', done: true },
  { icon: 'phone-portrait-outline', label: 'Phone verified', done: true },
  { icon: 'pricetags-outline', label: 'Professional profile', done: true },
  { icon: 'shield-checkmark-outline', label: 'Manual review', done: false },
];

export default function Review() {
  const { colors: C, isDark } = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { profile, refreshProfile } = useAuth();

  const [loading, setLoading] = useState(false);

  const statusKey = (profile?.verification_status || 'pending_review').toLowerCase();
  const status = STATUS_PRESENTATION[statusKey] || STATUS_PRESENTATION.pending_review;
  const toneColor = { success: C.success, warning: C.warning, danger: C.danger }[status.tone];

  const go = useCallback(async () => {
    setLoading(true);
    try {
      await refreshProfile?.();
      router.replace('/(onboarding)/welcome');
    } finally {
      setLoading(false);
    }
  }, [refreshProfile, router]);

  return (
    <View style={[S.root, { backgroundColor: C.background }]}>
      <Hero
        C={C}
        isDark={isDark}
        insets={insets}
        height={height}
        step={5}
        total={5}
        onBack={null}
        title="Verification submitted"
        subtitle="We’ve received your documents. Here’s what happens next."
      />

      <ScrollView
        contentContainerStyle={[S.scrollContent, { paddingBottom: insets.bottom + 160 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={S.cardsWrap}>
          {/* Status */}
          <View style={[S.card, { backgroundColor: C.surface, borderColor: C.border }]}>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusIcon,
                  { backgroundColor: withAlpha(toneColor, isDark ? 0.2 : 0.1) },
                ]}
              >
                <Ionicons name={status.icon} size={22} color={toneColor} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[S.sectionLabel, { color: C.muted }]}>CURRENT STATUS</Text>
                <Text style={[styles.statusValue, { color: C.text }]}>
                  {status.label}
                </Text>
              </View>
            </View>
            <Text style={[styles.statusBlurb, { color: C.muted }]}>{status.blurb}</Text>
          </View>

          {/* Timeline */}
          <View style={[S.card, { backgroundColor: C.surface, borderColor: C.border }]}>
            <Text style={[S.sectionLabel, { color: C.muted }]}>WHAT WE RECEIVED</Text>
            <View style={styles.timeline}>
              {TIMELINE.map((t, i) => (
                <View key={t.label} style={styles.tlRow}>
                  <View style={styles.tlIconCol}>
                    <View
                      style={[
                        styles.tlIcon,
                        {
                          backgroundColor: t.done
                            ? withAlpha(C.success, isDark ? 0.2 : 0.12)
                            : C.surfaceAlt,
                          borderColor: t.done ? withAlpha(C.success, 0.35) : C.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name={t.done ? 'checkmark' : t.icon}
                        size={14}
                        color={t.done ? C.success : C.muted}
                      />
                    </View>
                    {i < TIMELINE.length - 1 && (
                      <View
                        style={[
                          styles.tlLine,
                          { backgroundColor: t.done ? withAlpha(C.success, 0.3) : C.border },
                        ]}
                      />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.tlText,
                      { color: t.done ? C.text : C.muted },
                    ]}
                  >
                    {t.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* What next */}
          <View style={[S.card, { backgroundColor: C.surface, borderColor: C.border }]}>
            <Text style={[S.sectionLabel, { color: C.muted }]}>WHAT HAPPENS NEXT</Text>
            <View style={styles.nextList}>
              <NextRow C={C} icon="mail-outline" text="We’ll email you once review is complete." />
              <NextRow C={C} icon="apps-outline" text="You can explore the app while you wait." />
              <NextRow C={C} icon="lock-closed-outline" text="Payment features unlock after approval." />
            </View>
          </View>

          <TrustLine C={C} text="Your documents are encrypted and used only for verification." />
        </View>
      </ScrollView>

      <StickyCTA
        C={C}
        insets={insets}
        label="CONTINUE"
        onPress={go}
        disabled={false}
        loading={loading}
      />
    </View>
  );
}

function NextRow({ C, icon, text }) {
  return (
    <View style={styles.nextRow}>
      <View style={[styles.nextIcon, { backgroundColor: C.surfaceAlt }]}>
        <Ionicons name={icon} size={15} color={C.primary} />
      </View>
      <Text style={[styles.nextText, { color: C.text }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusIcon: {
    width: 44, height: 44, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center',
  },
  statusValue: { fontSize: 16, fontWeight: '800', marginTop: 2, letterSpacing: -0.2 },
  statusBlurb: { fontSize: 12.5, lineHeight: 17.5 },

  timeline: { gap: 4, marginTop: 2 },
  tlRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  tlIconCol: { alignItems: 'center', width: 32 },
  tlIcon: {
    width: 30, height: 30, borderRadius: 15,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1,
  },
  tlLine: { width: 2, height: 16, marginTop: 2 },
  tlText: { fontSize: 13.5, fontWeight: '700', flex: 1 },

  nextList: { gap: 10, marginTop: 2 },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nextIcon: {
    width: 30, height: 30, borderRadius: 9,
    alignItems: 'center', justifyContent: 'center',
  },
  nextText: { fontSize: 13, fontWeight: '600', flex: 1 },
});