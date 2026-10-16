import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, ActivityIndicator, Alert } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import AppHeader from '../../../src/components/AppHeader';
import { Button } from '../../../src/components/ui';
import { API } from '../../../src/lib/api';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import { withAlpha } from '../../../src/lib/color';
import { ENV } from '../../../src/lib/env';
import Constants from 'expo-constants';

export default function Approve() {

  const r = useRouter();
  const { id } = useLocalSearchParams();
  const { colors: C, radius } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(false);
  const [loadingJob, setLoadingJob] = useState(true);
  const [error, setError] = useState('');
  const [job, setJob] = useState(null);
  const [escrow, setEscrow] = useState(null);

  React.useEffect(() => {
    let active = true;
    const jobId = Array.isArray(id) ? id[0] : id;
    if (!jobId) { setError('Job ID is missing.'); setLoadingJob(false); return () => { active = false; }; }
    API.jobs.get(String(jobId)).then((response) => {
      if (!active) return;
      setJob(response?.data || null);
      setEscrow(response?.data?.escrow || null);
      if (!response?.data?.escrow) setError('This job does not have an escrow record.');
      else if (!['PROOF_SUBMITTED'].includes(response.data.escrow.status)) setError(`This job is not awaiting confirmation (status: ${response.data.escrow.status}).`);
    }).catch((loadError) => {
      if (active) setError(loadError?.message || 'Could not load proof for this job.');
    }).finally(() => { if (active) setLoadingJob(false); });
    return () => { active = false; };
  }, [id]);

  const go = useCallback(async () => {
    if (!escrow?.id) { setError('Escrow ID is missing. Refresh the job and try again.'); return; }
    setLoading(true);
    setError('');
    try {
      await API.escrow.confirmCompletion({ p_escrow_id: escrow.id });
      Alert.alert('Completion confirmed', 'The job is marked complete. Funds remain protected until payout settlement is verified.');
      r.replace(`/job/${Array.isArray(id) ? id[0] : id}`);
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Could not approve.');
    } finally {
      setLoading(false);
    }
  }, [id, r, escrow]);

  const imageBase = ENV.apiUrl.replace(/\/$/, '');
  const proofPhotos = (escrow?.proofs || []).map((proof) => ({ ...proof, displayUrl: /^https?:\/\//i.test(proof.url) ? proof.url : `${imageBase}${proof.url}` }));

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title={job?.title || 'Approve completion'} subtitle="Review proof" showBack />

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 140 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.intro}>
          <View
            style={[
              styles.iconBubble,
              { backgroundColor: withAlpha(C.primary, 0.10), borderRadius: radius.md },
            ]}
          >
            <Ionicons name="checkmark-circle" size={26} color={C.primary} />
          </View>
          <Text style={[styles.title, { color: C.text }]}>
            Approve this job?
          </Text>
          <Text style={[styles.subtitle, { color: C.muted }]}>
            Review the submitted photos. Confirmation marks the job complete; funds remain protected until payout settlement is verified.
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: C.surface, borderColor: C.border, borderRadius: radius.xl },
          ]}
        >
          <Text style={[styles.cardEyebrow, { color: C.muted }]}>WHAT HAPPENS NEXT</Text>
          <Step n={1} text="Your confirmation is recorded." C={C} />
          <Step n={2} text="Funds remain protected until payout is verified." C={C} />
          <Step n={3} text="A dispute can still be raised while funds remain unsettled." C={C} />
        </View>

        {loadingJob && <ActivityIndicator color={C.primary} />}

        {!loadingJob && !error && proofPhotos.length === 0 && (
          <Text style={[styles.subtitle, { color: C.muted, marginBottom: 16 }]}>No proof photos were attached to this job.</Text>
        )}

        {!!proofPhotos.length && (
          <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.border, borderRadius: radius.xl, marginBottom: 16 }]}>
            <Text style={[styles.cardEyebrow, { color: C.muted }]}>SUBMITTED PROOF · {proofPhotos.length} PHOTO(S)</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {proofPhotos.map((photo) => (
                <Image 
                  key={photo.id || photo.url} 
                  source={{ uri: photo.displayUrl }} 
                  style={{ width: '47%', aspectRatio: 1, borderRadius: radius.md, backgroundColor: C.surface }} 
                  resizeMode="cover" 
                />
              ))}
            </View>
          </View>
        )}

        {!!error && (
          <View
            style={[
              styles.warn,
              {
                backgroundColor: withAlpha(C.danger, 0.08),
                borderColor: withAlpha(C.danger, 0.22),
                borderRadius: radius.md,
              },
            ]}
          >
            <Ionicons name="alert-circle" size={15} color={C.danger} />
            <Text style={[styles.warnText, { color: C.danger }]}>{error}</Text>
          </View>
        )}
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
        <Button onPress={go} loading={loading} disabled={loadingJob || !!error || escrow?.status !== 'PROOF_SUBMITTED'} icon="checkmark">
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
      <View style={[styles.stepNum, { backgroundColor: withAlpha(C.primary, 0.10) }]}>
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
  iconBubble: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  title: {
    fontSize: 24, fontWeight: '800', letterSpacing: -0.6,
    lineHeight: 28, textAlign: 'center',
  },
  subtitle: {
    fontSize: 12.5, fontWeight: '500', lineHeight: 17,
    textAlign: 'center', maxWidth: 300,
  },
  card: { padding: 16, gap: 12, marginBottom: 8, borderWidth: StyleSheet.hairlineWidth },
  cardEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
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