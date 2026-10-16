import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import AppHeader from '../../../src/components/AppHeader';
import { Button } from '../../../src/components/ui';
import { API } from '../../../src/lib/api';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import { withAlpha } from '../../../src/lib/color';

export default function Confirm() {
  const r = useRouter();
  const { escrowId } = useLocalSearchParams();
  const { colors: C, radius } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(false);

  const go = useCallback(async () => {
    setLoading(true);
    try {
      if (!escrowId || Array.isArray(escrowId)) throw new Error('Escrow ID is missing. Reopen this screen from the escrow details.');
      await API.escrow.confirmCompletion({ p_escrow_id: escrowId });
      Alert.alert('Completion confirmed', 'The job is marked complete. Funds remain protected until payout settlement is verified.');
      r.back();
    } catch (error) {
      Alert.alert('Could not confirm completion', error?.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [escrowId, r]);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Confirm completion" subtitle="Escrow" showBack />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 140 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ── */}
        <View style={styles.intro}>
          <View
            style={[
              styles.iconBubble,
              {
                backgroundColor: withAlpha(C.primary, 0.10),
                borderRadius: radius.md,
              },
            ]}
          >
            <Ionicons name="checkmark-circle" size={26} color={C.primary} />
          </View>
          <Text style={[styles.title, { color: C.text }]}>
            Confirm completion?
          </Text>
          <Text style={[styles.subtitle, { color: C.muted }]}>
            This records your approval. Funds remain protected until a verified payment-provider payout is completed.
          </Text>
        </View>

        {/* ── What happens ── */}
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
          <Step n={1} text="Escrow moves to release pending." C={C} />
          <Step n={2} text="A payout is recorded only after the payment provider confirms settlement." C={C} />
          <Step n={3} text="Disputes can be opened during the window." C={C} />
        </View>

        {/* ── Warning ── */}
        <View
          style={[
            styles.warn,
            {
              backgroundColor: withAlpha(C.warning, 0.08),
              borderColor: withAlpha(C.warning, 0.22),
              borderRadius: radius.md,
            },
          ]}
        >
          <Ionicons name="information-circle" size={15} color={C.warning} />
          <Text style={[styles.warnText, { color: C.warning }]}>
            Only confirm if the work matches what was agreed. Raise a dispute
            if it doesn’t.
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
        <Button onPress={go} loading={loading} icon="checkmark">
          Confirm completion
        </Button>
        <Button variant="ghost" onPress={() => r.back()} style={{ marginTop: 6 }}>
          Not yet
        </Button>
      </View>
    </View>
  );
}

function Step({ n, text, C }) {
  return (
    <View style={styles.stepRow}>
      <View style={[styles.stepNum, { backgroundColor: C.primarySoft }]}>
        <Text style={[styles.stepNumText, { color: C.primary }]}>{n}</Text>
      </View>
      <Text style={[styles.stepText, { color: C.muted }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 12 },

  intro: { alignItems: 'center', gap: 10, marginBottom: 24, marginTop: 12 },
  iconBubble: {
    width: 56, height: 56,
    alignItems: 'center', justifyContent: 'center',
  },
  title: {
    fontSize: 24, fontWeight: '800',
    letterSpacing: -0.6, lineHeight: 28, textAlign: 'center',
  },
  subtitle: {
    fontSize: 12.5, fontWeight: '500',
    lineHeight: 17, textAlign: 'center', maxWidth: 300,
  },

  card: {
    padding: 16, gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  cardEyebrow: {
    fontSize: 10, fontWeight: '800', letterSpacing: 1.4,
  },

  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepNum: {
    width: 22, height: 22, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center',
  },
  stepNumText: { fontSize: 10, fontWeight: '800' },
  stepText: { flex: 1, fontSize: 12.5, lineHeight: 17 },

  warn: {
    flexDirection: 'row', alignItems: 'flex-start',
    gap: 8, padding: 12, marginTop: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  warnText: { flex: 1, fontSize: 11.5, lineHeight: 16, fontWeight: '600' },

  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingTop: 14, paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});