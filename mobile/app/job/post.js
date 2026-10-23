import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, Image, Alert,
  KeyboardAvoidingView, Platform, TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';

import AppHeader from '../../src/components/AppHeader';
import { Field, Button } from '../../src/components/ui';
import { API } from '../../src/lib/api';
import { typedApi } from '../../src/core/api/client';
import { useMutationQueue } from '../../src/hooks/useMutationQueue';
import { useAuth } from '../../src/providers/AuthProvider';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { withAlpha } from '../../src/lib/color';

const MAX_JOB_IMAGES = 6;

export default function PostJob() {
  const router = useRouter();
  const { profile } = useAuth();
  const { colors: C, radius } = useAppTheme();
  const insets = useSafeAreaInsets();
  const mutate = useMutationQueue();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(null);

  const descRef = useRef(null);
  const locationRef = useRef(null);

  const clientId = profile?.id ?? profile?.userId ?? null;

  const titleValid = title.trim().length >= 3;
  const descValid = description.trim().length >= 10;
  const locationFilled = location.trim().length > 0;

  const canSubmit = useMemo(
    () => !!clientId && titleValid && descValid && !loading,
    [clientId, titleValid, descValid, loading],
  );

  // Single status slot — shows error OR hint, never both
  const status = useMemo(() => {
    if (error) return { kind: 'error', text: error };
    if (!clientId) return { kind: 'hint', text: 'Sign in to post a job.' };
    if (!titleValid && title.length > 0)
      return { kind: 'hint', text: 'Title needs at least 3 characters.' };
    if (!descValid && description.length > 0)
      return { kind: 'hint', text: 'Description needs at least 10 characters.' };
    return null;
  }, [error, clientId, titleValid, title.length, descValid, description.length]);

  // CTA label reflects what's blocking
  const ctaLabel = useMemo(() => {
    if (loading) return 'Posting…';
    if (!titleValid) return 'Add a title';
    if (!descValid) return 'Add a description';
    return 'Post request';
  }, [loading, titleValid, descValid]);

  // 3-step progress: title, description, location
  const completedSteps = [titleValid, descValid, locationFilled].filter(Boolean).length;

  const pickImages = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Photo access needed',
          'Enable photo access in Settings to attach work photos.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => ImagePicker.requestMediaLibraryPermissionsAsync() },
          ]
        );
        return;
      }
      const remaining = MAX_JOB_IMAGES - images.length;
      if (remaining <= 0) {
        Alert.alert('Image limit', `A job can have at most ${MAX_JOB_IMAGES} photos.`);
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.85,
        allowsMultipleSelection: true,
        selectionLimit: remaining,
      });
      if (res.canceled) return;
      setImages((prev) => [
        ...prev,
        ...res.assets.slice(0, remaining).map((a) => ({
          uri: a.uri,
          mimeType: a.mimeType || 'image/jpeg',
        })),
      ]);
    } catch (e) {
      setError(e?.message || 'Unable to attach images. Please try again.');
    }
  }, [images.length]);

  const removeImage = useCallback((uri) => {
    setImages((prev) => prev.filter((img) => img.uri !== uri));
  }, []);

  const go = useCallback(async () => {
    if (!canSubmit) return;
    if (!clientId) {
      setError('Your session is missing an identity. Please sign in again.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const clientGeneratedUuid = `job-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;

      const result = await mutate({
        scope: 'job.create',
        payload: {
          title: title.trim(),
          description: description.trim(),
          location: location.trim(),
          clientGeneratedUuid,
        },
        execute: (p) => API.jobs.create(p),
      });

      if (result?.queued) {
        if (images.length > 0) {
          Alert.alert(
            'Queued offline',
            'Your job was queued for later sending. Attached photos could not be uploaded — add them from the job once it posts.',
          );
        }
        router.back();
      } else {
        const jobId = result?.data?.id || result?.id;
        if (jobId && images.length > 0) {
          const failures = [];
          for (const img of images) {
            try {
              await typedApi.jobs.addImage(jobId, img.uri, img.mimeType);
            } catch (e) {
              failures.push({ image: img, error: e });
            }
          }
          if (failures.length > 0) {
            const firstError = failures[0]?.error;
            const reference = firstError?.correlationId ? ` Reference: ${firstError.correlationId}` : '';
            const detail = firstError?.userMessage || firstError?.message;
            Alert.alert(
              'Job posted — photos need attention',
              `${failures.length} of ${images.length} photo(s) could not be attached.${detail ? ` ${detail}` : ' Check your connection and photo format.'}${reference}`,
              [
                { text: 'Later', style: 'cancel', onPress: () => router.replace('/(tabs-client)/jobs') },
                { text: 'Open job', onPress: () => router.replace(`/job/${jobId}`) },
              ],
            );
            return;
          }
        }
        router.replace('/(tabs-client)/jobs');
      }
    } catch (e) {
      setError(
        e?.userMessage || e?.message || 'Could not post your job. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [canSubmit, clientId, title, description, location, images, mutate, router]);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <AppHeader title="Post a job" subtitle="New request" showBack />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: insets.bottom + 140 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Progress strip ── */}
          <View style={styles.progressRow}>
            <View style={styles.progressTrack}>
              {[0, 1, 2].map((i) => (
                <View
                  key={i}
                  style={[
                    styles.progressSeg,
                    {
                      backgroundColor:
                        i < completedSteps ? C.primary : C.border,
                    },
                  ]}
                />
              ))}
            </View>
            <Text style={[styles.progressLabel, { color: C.muted }]}>
              {completedSteps}/3 · {completedSteps === 3 ? 'Ready' : 'Complete to post'}
            </Text>
          </View>

          {/* ── Form card ── */}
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
            <Field
              label="TITLE · MIN 3 CHARS"
              icon="create-outline"
              value={title}
              onChangeText={(v) => {
                setTitle(v);
                if (error) setError('');
              }}
              placeholder="e.g. Fix leaking kitchen tap"
              autoCapitalize="sentences"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => descRef.current?.focus()}
              focused={focused === 'title'}
              onFocus={() => setFocused('title')}
              onBlur={() => setFocused(null)}
              maxLength={80}
            />

            <Field
              ref={descRef}
              label="DESCRIPTION · MIN 10 CHARS"
              icon="document-text-outline"
              value={description}
              onChangeText={(v) => {
                setDescription(v);
                if (error) setError('');
              }}
              placeholder="What needs doing? Include any relevant details."
              multiline
              minHeight={120}
              maxHeight={220}
              focused={focused === 'description'}
              onFocus={() => setFocused('description')}
              onBlur={() => setFocused(null)}
              maxLength={1200}
            />

            <Field
              ref={locationRef}
              label="LOCATION · OPTIONAL"
              icon="location-outline"
              value={location}
              onChangeText={(v) => {
                setLocation(v);
                if (error) setError('');
              }}
              placeholder="Suburb, city"
              autoCapitalize="words"
              returnKeyType="done"
              onSubmitEditing={go}
              focused={focused === 'location'}
              onFocus={() => setFocused('location')}
              onBlur={() => setFocused(null)}
            />

            {/* ── Work photos ── */}
            <View style={styles.imagesBlock}>
              <Text style={[styles.imagesLabel, { color: C.muted }]}>
                PHOTOS OF THE WORK · OPTIONAL · MAX {MAX_JOB_IMAGES}
              </Text>
              <View style={styles.thumbsRow}>
                {images.map((img) => (
                  <View key={img.uri} style={styles.thumbWrap}>
                    <Image source={{ uri: img.uri }} style={styles.thumb} />
                    <Pressable
                      onPress={() => removeImage(img.uri)}
                      accessibilityRole="button"
                      accessibilityLabel="Remove photo"
                      style={({ pressed }) => [
                        styles.thumbRemove,
                        { opacity: pressed ? 0.7 : 1 },
                      ]}
                    >
                      <Ionicons name="close" size={14} color="#fff" />
                    </Pressable>
                  </View>
                ))}
                {images.length < MAX_JOB_IMAGES && (
                  <Pressable
                    onPress={pickImages}
                    accessibilityRole="button"
                    accessibilityLabel="Attach photos"
                    style={({ pressed }) => [
                      styles.thumbAdd,
                      {
                        borderColor: C.border,
                        backgroundColor: pressed ? withAlpha(C.primary, 0.08) : 'transparent',
                      },
                    ]}
                  >
                    <Ionicons name="images-outline" size={20} color={C.primary} />
                    <Text style={[styles.thumbAddText, { color: C.muted }]}>
                      {images.length === 0 ? 'Add photos' : 'More'}
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>

          {/* ── Single inline status (error OR hint) ── */}
          {!!status && (
            <View
              accessibilityLiveRegion="polite"
              style={[
                styles.statusRow,
                status.kind === 'error'
                  ? {
                      backgroundColor: withAlpha(C.danger, 0.08),
                      borderColor: withAlpha(C.danger, 0.25),
                    }
                  : {
                      backgroundColor: 'transparent',
                      borderColor: 'transparent',
                    },
              ]}
            >
              <Ionicons
                name={
                  status.kind === 'error'
                    ? 'alert-circle'
                    : 'information-circle-outline'
                }
                size={14}
                color={status.kind === 'error' ? C.danger : C.muted}
              />
              <Text
                style={[
                  styles.statusText,
                  {
                    color: status.kind === 'error' ? C.danger : C.muted,
                  },
                ]}
              >
                {status.text}
              </Text>
            </View>
          )}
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
            onPress={go}
            disabled={!canSubmit}
            loading={loading}
            icon="arrow-forward"
          >
            {ctaLabel}
          </Button>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 8 },

  /* Progress strip */
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
    marginBottom: 16,
  },
  progressTrack: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
  },
  progressSeg: {
    flex: 1,
    height: 3,
    borderRadius: 2,
  },
  progressLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },

  /* Form card */
  card: {
    padding: 16,
    gap: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },

  /* Inline status */
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    marginTop: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
  },
  statusText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 15,
  },

  /* Work photos */
  imagesBlock: {
    gap: 10,
  },
  imagesLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  thumbsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  thumbWrap: {
    width: 76,
    height: 76,
  },
  thumb: {
    width: 76,
    height: 76,
    borderRadius: 12,
  },
  thumbRemove: {
    position: 'absolute',
    top: -7,
    right: -7,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#111827',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbAdd: {
    width: 76,
    height: 76,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  thumbAddText: {
    fontSize: 10,
    fontWeight: '600',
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