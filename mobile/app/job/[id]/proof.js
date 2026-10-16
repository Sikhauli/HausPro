import React, { useState, useCallback, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, Image, Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import AppHeader from '../../../src/components/AppHeader';
import { Button } from '../../../src/components/ui';
import { API } from '../../../src/lib/api';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import { withAlpha } from '../../../src/lib/color';

const MIN_PHOTOS = 2;
const MAX_PHOTOS = 5;

export default function Proof() {

  const params = useLocalSearchParams();
  const routeJobId = Array.isArray(params.jobId) ? params.jobId[0] : params.jobId;
  const routeId = Array.isArray(params.id) ? params.id[0] : params.id;
  const resolvedJobId = routeJobId || routeId;
  const r = useRouter();
  const { colors: C, radius } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [escrow, setEscrow] = useState(null);
  const [job, setJob] = useState(null);
  const [loadingJob, setLoadingJob] = useState(true);
  const [error, setError] = useState('');

  const pick = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('Photo access needed', 'Allow photo library access to attach completion proof.'); return; }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_PHOTOS - photos.length,
      quality: 0.85,
    });
    if (!res.canceled) {
      setPhotos((prev) => [...prev, ...res.assets].slice(0, MAX_PHOTOS));
    }
  }, [photos.length]);

  const remove = useCallback((uri) => {
    setPhotos((prev) => prev.filter((p) => p.uri !== uri));
  }, []);

  const submit = useCallback(async () => {
    if (!resolvedJobId) {
      Alert.alert('Unable to submit proof', 'The job ID is missing. Return to the job and open proof submission again.');
      return;
    }
    if (photos.length < MIN_PHOTOS || photos.length > MAX_PHOTOS) {
      Alert.alert('Photos required', `Select between ${MIN_PHOTOS} and ${MAX_PHOTOS} photos.`);
      return;
    }

    setLoading(true);
    setError('');
    try {
      // Device file:// URIs are private to this phone; upload first and submit server URLs.
      const uploaded = [];
      for (const photo of photos) {
        const response = await API.escrow.uploadProofPhoto(String(resolvedJobId), photo.uri, photo.mimeType || 'image/jpeg');
        const url = response?.data?.url;
        if (!url) throw new Error('The server did not return a URL for one of the photos.');
        uploaded.push(url);
      }
      await API.escrow.submitProof({ jobId: String(resolvedJobId), photo_urls: uploaded });
      r.replace({
        pathname: '/job/proof-submitted',
        params: {
          jobId: String(resolvedJobId),
          jobTitle: job?.title || '',
          clientName: '',
          count: String(photos.length),
        },
      });
    } catch (submitError) {
      const message = submitError?.message || 'Please check your connection and try again.';
      setError(message);
      Alert.alert('Proof was not submitted', message);
    } finally {
      setLoading(false);
    }
  }, [photos, r, resolvedJobId, job]);

  useEffect(() => {
    let active = true;
    if (!resolvedJobId) {
      setLoadingJob(false);
      setError('Missing job ID. Open this screen from a job.');
      return () => { active = false; };
    }
    setLoadingJob(true);
    API.jobs.get(String(resolvedJobId))
      .then((res) => {
        if (!active) return;
        const jobData = res?.data;
        setJob(jobData || null);
        setEscrow(jobData?.escrow || null);
        if (!jobData?.escrow) setError('This job does not have an escrow record yet.');
      })
      .catch((loadError) => {
        if (!active) return;
        setError(loadError?.message || 'Could not load this job.');
      })
      .finally(() => { if (active) setLoadingJob(false); });
    return () => { active = false; };
  }, [resolvedJobId]);

  const alreadySubmitted = ['PROOF_SUBMITTED', 'CONFIRMED', 'RELEASED', 'DISPUTED', 'REFUNDED'].includes(escrow?.status);
  const canSubmit = photos.length >= MIN_PHOTOS && photos.length <= MAX_PHOTOS && !loading && !loadingJob && !alreadySubmitted && escrow?.status === 'LOCKED' && !!resolvedJobId;

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Proof of delivery" subtitle="Escrow" showBack />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 140 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Intro ── */}
        <View style={styles.intro}>
          <Text style={[styles.title, { color: C.text }]}>
            Upload proof
          </Text>
          <Text style={[styles.subtitle, { color: C.muted }]}>
            Clear before/after photos protect you if a dispute is raised.
          </Text>
        </View>

        {(loadingJob || error || (escrow && escrow.status !== 'LOCKED')) && (
          <View style={[styles.noteRow, { marginBottom: 14 }]}>
            <Ionicons name={loadingJob ? 'time-outline' : 'information-circle-outline'} size={15} color={C.muted} />
            <Text style={[styles.noteText, { color: C.muted }]}>
              {loadingJob ? 'Loading job and escrow status…' : error || `Proof cannot be submitted while escrow is ${String(escrow?.status || 'unavailable').toLowerCase().replace(/_/g, ' ')}.`}
            </Text>
          </View>
        )}

        {/* ── Photo grid card ── */}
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
          {/* Counter */}
          <View style={styles.counterRow}>
            <Text style={[styles.counterLabel, { color: C.muted }]}>
              PHOTOS
            </Text>
            <Text style={[styles.counterValue, { color: C.text }]}>
              {photos.length}/{MAX_PHOTOS}
            </Text>
          </View>

          {/* Grid */}
          <View style={styles.grid}>
            {photos.map((p) => (
              <View
                key={p.uri}
                style={[
                  styles.thumb,
                  {
                    borderColor: C.border,
                    borderRadius: radius.md,
                    backgroundColor: C.surfaceAlt,
                  },
                ]}
              >
                <Image source={{ uri: p.uri }} style={styles.thumbImg} />
                <Pressable
                  onPress={() => remove(p.uri)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Remove photo"
                  style={[
                    styles.thumbRemove,
                    { backgroundColor: withAlpha('#000', 0.55) },
                  ]}
                >
                  <Ionicons name="close" size={12} color="#fff" />
                </Pressable>
              </View>
            ))}

            {photos.length < MAX_PHOTOS && (
              <Pressable
                onPress={pick}
                accessibilityRole="button"
                accessibilityLabel="Add photo"
                style={({ pressed }) => [
                  styles.addTile,
                  {
                    borderColor: C.border,
                    borderRadius: radius.md,
                    backgroundColor: C.surfaceAlt,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Ionicons name="add" size={22} color={C.primary} />
                <Text style={[styles.addText, { color: C.muted }]}>Add</Text>
              </Pressable>
            )}
          </View>

          {/* Requirement note */}
          <View style={styles.noteRow}>
            <Ionicons
              name={photos.length >= MIN_PHOTOS ? 'checkmark-circle' : 'information-circle-outline'}
              size={14}
              color={photos.length >= MIN_PHOTOS ? C.success : C.muted}
            />
            <Text
              style={[
                styles.noteText,
                {
                  color: photos.length >= MIN_PHOTOS ? C.success : C.muted,
                },
              ]}
            >
              {photos.length >= MIN_PHOTOS
                ? 'Requirement met.'
                : `At least ${MIN_PHOTOS} photos are required.`}
            </Text>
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
          onPress={submit}
          disabled={!canSubmit}
          loading={loading}
          icon="cloud-upload-outline"
        >
          Submit proof
        </Button>
      </View>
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
    lineHeight: 17, maxWidth: 300,
  },

  card: {
    padding: 16, gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  counterRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center',
  },
  counterLabel: {
    fontSize: 10, fontWeight: '800', letterSpacing: 1.4,
  },
  counterValue: { fontSize: 13, fontWeight: '800' },

  grid: {
    flexDirection: 'row', flexWrap: 'wrap',
    gap: 10,
  },
  thumb: {
    width: '31%',
    aspectRatio: 1,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  thumbImg: { width: '100%', height: '100%' },
  thumbRemove: {
    position: 'absolute', top: 4, right: 4,
    width: 20, height: 20, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  addTile: {
    width: '31%',
    aspectRatio: 1,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    gap: 2,
  },
  addText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.4 },

  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  noteText: { fontSize: 11.5, fontWeight: '600' },

  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingTop: 14, paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});