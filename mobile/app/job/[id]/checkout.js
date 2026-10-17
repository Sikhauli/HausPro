import React, { useState, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import AppHeader from '../../../src/components/AppHeader';
import { Button } from '../../../src/components/ui';
import { API } from '../../../src/lib/api';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import { withAlpha } from '../../../src/lib/color';

export default function Checkout() {
  
  const { id: jobId, quoteId } = useLocalSearchParams();
  const r = useRouter();
  const { colors: C, radius } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(false);
  const paymentInFlight = useRef(false);
  const [status, setStatus] = useState({ kind: 'ready', text: 'Ready to pay' });


  const pay = useCallback(async () => {
    if (paymentInFlight.current) return;
    paymentInFlight.current = true;
    setLoading(true);
    setStatus({ kind: 'ready', text: 'Preparing…' });
    try {
      const quotesResponse = await API.jobs.quotes(String(jobId));
      const selectedQuote = (quotesResponse?.data || []).find((quote) => quote.id === String(quoteId));
      if (!selectedQuote || !Number.isSafeInteger(Number(selectedQuote.amountCents))) {
        throw new Error('This quote is no longer available. Return to the job and refresh the quotes.');
      }
      const accepted = await API.jobs.acceptQuote({
        p_job_id: jobId,
        p_quote_id: quoteId,
        expectedAmountCents: Number(selectedQuote.amountCents),
      });
      const payment = await API.payments.create({
        jobId,
        quoteId,
        paymentIntentId: accepted?.data?.payment_intent_id,
      });
      const paymentId = payment?.data?.paymentIntentId;
  
      if (payment?.data?.mode === 'mock' || process.env.EXPO_PUBLIC_PAYMENT_MODE === 'mock') {
        await API.payments.mockConfirm(paymentId);
        // Go straight to success in mock mode
        r.replace({
          pathname: '/job/[id]/payment-success',
          params: { id: String(jobId), paymentId: String(paymentId), quoteId: String(quoteId) },
        });
      } else {
        const url = payment?.data?.checkout_url;
        if (url) await WebBrowser.openBrowserAsync(url);
        // Whether they paid or not, hand off to the polling screen
        r.replace({
          pathname: '/job/[id]/payment-pending',
          params: { id: String(jobId), paymentId: String(paymentId), quoteId: String(quoteId) },
        });
      }
    } catch (e) {
      setStatus({
        kind: 'error',
        text: e?.userMessage || 'Payment could not start.',
      });
    } finally {
      paymentInFlight.current = false;
      setLoading(false);
    }
  }, [jobId, quoteId, r]);

  const tone = {
    ready: C.muted,
    pending: C.warning,
    success: C.success,
    error: C.danger,
  }[status.kind];

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Secure checkout" subtitle="Payment" showBack />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 100 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Intro ── */}
        <View style={styles.intro}>
          <Text style={[styles.title, { color: C.text }]}>
            Confirm and pay
          </Text>
          <Text style={[styles.subtitle, { color: C.muted }]}>
            Funds are held in escrow and released only after you confirm the
            work is complete.
          </Text>
        </View>

        {/* ── Protected payment ── */}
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
          <View style={styles.headRow}>
            <View
              style={[
                styles.iconBubble,
                {
                  backgroundColor: withAlpha(C.primary, 0.10),
                  borderRadius: radius.md,
                },
              ]}
            >
              <Ionicons name="shield-checkmark" size={18} color={C.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.cardTitle, { color: C.text }]}>
                Protected payment
              </Text>
              <Text style={[styles.cardSub, { color: C.muted }]}>
                Bank-grade escrow
              </Text>
            </View>
          </View>

          <Text style={[styles.blurb, { color: C.muted }]}>
            Funds are locked only after the signed Stitch webhook confirms the
            matching amount. Returning from the browser is not treated as proof
            of payment.
          </Text>
        </View>

        {/* ── Fee breakdown ── */}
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
            FEE BREAKDOWN
          </Text>

          <FeeRow label="Quote" value="Server calculated" C={C} />
          <FeeRow label="Platform fee" value="No extra checkout fee" C={C} />

          <View
            style={[
              styles.statusRow,
              { borderTopColor: C.border, borderTopWidth: StyleSheet.hairlineWidth },
            ]}
          >
            <Text style={[styles.feeLabel, { color: C.muted }]}>Status</Text>
            <View style={styles.statusValue}>
              <View style={[styles.statusDot, { backgroundColor: tone }]} />
              <Text style={[styles.statusText, { color: tone }]}>
                {status.text}
              </Text>
            </View>
          </View>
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
          onPress={pay}
          loading={loading}
          disabled={loading || status.kind === 'success'}
          icon="arrow-forward"
        >
          Continue to Stitch
        </Button>
      </View>
    </View>
  );
}

function FeeRow({ label, value, C }) {
  return (
    <View style={styles.feeRow}>
      <Text style={[styles.feeLabel, { color: C.muted }]}>{label}</Text>
      <Text style={[styles.feeValue, { color: C.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 12 },

  intro: { gap: 6, marginBottom: 20 },
  title: {
    fontSize: 24, fontWeight: '800',
    letterSpacing: -0.6, lineHeight: 28,
  },
  subtitle: {
    fontSize: 12.5, fontWeight: '500',
    lineHeight: 17, maxWidth: 320,
  },

  card: {
    padding: 16, gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBubble: {
    width: 40, height: 40,
    alignItems: 'center', justifyContent: 'center',
  },
  cardTitle: { fontSize: 14.5, fontWeight: '800', letterSpacing: -0.2 },
  cardSub: { fontSize: 11.5, fontWeight: '600' },
  cardEyebrow: {
    fontSize: 10, fontWeight: '800', letterSpacing: 1.4,
    marginBottom: 4,
  },

  blurb: { fontSize: 12.5, lineHeight: 17.5 },

  feeRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingVertical: 4,
  },
  feeLabel: { fontSize: 12.5, fontWeight: '600' },
  feeValue: { fontSize: 12.5, fontWeight: '700' },

  statusRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingTop: 12, marginTop: 4,
  },
  statusValue: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 12.5, fontWeight: '800' },

  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingTop: 14, paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});