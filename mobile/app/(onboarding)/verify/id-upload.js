import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Image,
  Linking,
  useWindowDimensions,
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { API } from '../../../src/lib/api';
import { useAppTheme } from '../../../src/theme/ThemeProvider';

const TIPS = [
  { icon: 'sunny-outline', text: 'Even lighting, no glare' },
  { icon: 'scan-outline', text: 'All four corners visible' },
  { icon: 'text-outline', text: 'Text sharp and readable' },
];

export default function IdUpload() {
  const { colors: C, isDark } = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const [uri, setUri] = useState(null);
  const [side, setSide] = useState('front'); // 'front' | 'back'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const canContinue = useMemo(() => !!uri && !loading, [uri, loading]);

  const pick = useCallback(async (source) => {
    try {
      setError('');
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Camera access needed',
            'Enable camera access in Settings to photograph your ID.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings() },
            ]
          );
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Photo access needed',
            'Enable photo access in Settings to select your ID.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings() },
            ]
          );
          return;
        }
      }

      const opts = {
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.9,
        allowsEditing: false,
      };

      const res =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              cameraType: ImagePicker.CameraType.back,
              ...opts,
            })
          : await ImagePicker.launchImageLibraryAsync(opts);

      if (res.canceled) return;

      const out = await ImageManipulator.manipulateAsync(
        res.assets[0].uri,
        [{ resize: { width: 1600 } }],
        { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG }
      );
      setUri(out.uri);
    } catch (e) {
      setError(e?.message || 'Unable to process image. Please try again.');
    }
  }, []);

  const submit = useCallback(async () => {
    if (!canContinue) return;
    setLoading(true);
    setError('');
    try {
      await API.verification.uploadPhoto({ kind: 'id', uri, side });
      router.push('/(onboarding)/verify/selfie-liveness');
    } catch (e) {
      setError(e?.userMessage || e?.message || 'Upload failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [canContinue, uri, side, router]);

  return (
    <View style={[styles.root, { backgroundColor: C.background }]}>
      <Hero
        C={C}
        isDark={isDark}
        insets={insets}
        height={height}
        step={1}
        total={5}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(onboarding)/verification-gate'))}
        title="ID document"
        subtitle="Photograph your government-issued ID. All four corners must be visible."
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 160 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.cardsWrap}>
          {/* Preview */}
          <View
            style={[
              styles.card,
              { backgroundColor: C.surface, borderColor: C.border },
            ]}
          >
            <View style={styles.sideTabs}>
              {['front', 'back'].map((s) => {
                const active = side === s;
                return (
                  <Pressable
                    key={s}
                    onPress={() => setSide(s)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.sideTab,
                      {
                        backgroundColor: active ? withAlpha(C.primary, isDark ? 0.2 : 0.1) : 'transparent',
                        borderColor: active ? withAlpha(C.primary, 0.35) : C.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.sideTabText,
                        { color: active ? C.primary : C.muted },
                      ]}
                    >
                      {s === 'front' ? 'FRONT' : 'BACK'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View
              style={[
                styles.preview,
                {
                  backgroundColor: C.surfaceAlt,
                  borderColor: uri ? 'transparent' : C.border,
                },
              ]}
            >
              {uri ? (
                <>
                  <Image source={{ uri }} style={styles.previewImg} resizeMode="cover" />
                  <Pressable
                    onPress={() => setUri(null)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Remove image"
                    style={[styles.removeBtn, { backgroundColor: withAlpha('#000', 0.6) }]}
                  >
                    <Ionicons name="close" size={16} color="#fff" />
                  </Pressable>
                </>
              ) : (
                <View style={styles.previewEmpty}>
                  <Ionicons name="card-outline" size={36} color={C.muted} />
                  <Text style={[styles.previewEmptyText, { color: C.muted }]}>
                    No document selected
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.actions}>
              <Pressable
                onPress={() => pick('camera')}
                disabled={loading}
                style={({ pressed }) => [
                  styles.actionBtn,
                  {
                    borderColor: C.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
                accessibilityRole="button"
              >
                <Ionicons name="camera-outline" size={18} color={C.primary} />
                <Text style={[styles.actionText, { color: C.primary }]}>
                  Take photo
                </Text>
              </Pressable>
              <Pressable
                onPress={() => pick('library')}
                disabled={loading}
                style={({ pressed }) => [
                  styles.actionBtn,
                  {
                    borderColor: C.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
                accessibilityRole="button"
              >
                <Ionicons name="images-outline" size={18} color={C.primary} />
                <Text style={[styles.actionText, { color: C.primary }]}>
                  Choose from library
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Tips */}
          <View
            style={[
              styles.card,
              { backgroundColor: C.surface, borderColor: C.border },
            ]}
          >
            <Text style={[styles.sectionLabel, { color: C.muted }]}>
              FOR BEST RESULTS
            </Text>
            <View style={styles.tips}>
              {TIPS.map((t) => (
                <View key={t.text} style={styles.tipRow}>
                  <View
                    style={[styles.tipIcon, { backgroundColor: C.surfaceAlt }]}
                  >
                    <Ionicons name={t.icon} size={14} color={C.primary} />
                  </View>
                  <Text style={[styles.tipText, { color: C.text }]}>{t.text}</Text>
                </View>
              ))}
            </View>
          </View>

          <TrustLine C={C} text="Encrypted in transit and at rest. Never shared with third parties." />

          {!!error && <ErrorBox C={C} message={error} />}
        </View>
      </ScrollView>

      <StickyCTA
        C={C}
        insets={insets}
        label="CONTINUE"
        onPress={submit}
        disabled={!canContinue}
        loading={loading}
      />
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*                          Shared building blocks                            */
/* -------------------------------------------------------------------------- */

export function Hero({ C, isDark, insets, height, step, total, title, subtitle, onBack }) {
  const progress = (step / total) * 100;
  return (
    <LinearGradient
      colors={isDark ? [C.primary, '#0B1220'] : [C.primary, shade(C.primary, -0.25)]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.hero,
        { paddingTop: insets.top + 20, minHeight: Math.max(200, height * 0.26) },
      ]}
    >
      <View pointerEvents="none" style={[styles.orb, styles.orbA]} />
      <View pointerEvents="none" style={[styles.orb, styles.orbB]} />

      <View style={styles.heroTop}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={styles.backBtn}
          >
            <Ionicons name="chevron-back" size={20} color="#fff" />
          </Pressable>
        ) : (
          <View style={{ width: 34 }} />
        )}

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>
        <Text style={styles.progressText}>
          {step}/{total}
        </Text>
      </View>

      <View style={{ marginTop: 'auto', paddingBottom: 22 }}>
        <Text style={styles.heroTitle}>{title}</Text>
        <Text style={styles.heroSubtitle}>{subtitle}</Text>
      </View>
    </LinearGradient>
  );
}

export function StickyCTA({ C, insets, label, onPress, disabled, loading, helper }) {
  const enabled = !disabled && !loading;
  return (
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
      <Pressable
        onPress={onPress}
        disabled={!enabled}
        accessibilityRole="button"
        accessibilityState={{ disabled: !enabled, busy: loading }}
        style={({ pressed }) => [
          styles.cta,
          {
            backgroundColor: enabled ? C.primary : withAlpha(C.primary, 0.35),
            opacity: pressed ? 0.92 : 1,
            transform: [{ scale: pressed ? 0.99 : 1 }],
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.ctaText}>{label}</Text>
        )}
      </Pressable>
      {helper ? (
        <Text style={[styles.ctaHelper, { color: C.muted }]}>{helper}</Text>
      ) : null}
    </View>
  );
}

export function ErrorBox({ C, message }) {
  return (
    <View
      style={[
        styles.errorBox,
        {
          backgroundColor: withAlpha(C.danger, 0.08),
          borderColor: withAlpha(C.danger, 0.25),
        },
      ]}
      accessibilityLiveRegion="polite"
    >
      <Ionicons name="alert-circle" size={16} color={C.danger} />
      <Text style={[styles.errorText, { color: C.danger }]}>{message}</Text>
    </View>
  );
}

export function TrustLine({ C, text }) {
  return (
    <View style={styles.trustRow}>
      <Ionicons name="shield-checkmark" size={13} color={C.muted} />
      <Text style={[styles.trustText, { color: C.muted }]}>{text}</Text>
    </View>
  );
}

export function withAlpha(hex, alpha) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  if (!m) return hex;
  const r = parseInt(m[1], 16);
  const g = parseInt(m[2], 16);
  const b = parseInt(m[3], 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function shade(hex, amount) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  if (!m) return hex;
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  const r = clamp(parseInt(m[1], 16) + 255 * amount);
  const g = clamp(parseInt(m[2], 16) + 255 * amount);
  const b = clamp(parseInt(m[3], 16) + 255 * amount);
  return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

/* -------------------------------------------------------------------------- */
/*                                  Styles                                    */
/* -------------------------------------------------------------------------- */

export const styles = StyleSheet.create({
  root: { flex: 1 },

  hero: { paddingHorizontal: 24, justifyContent: 'space-between', overflow: 'hidden' },
  orb: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)' },
  orbA: { width: 220, height: 220, top: -70, right: -60 },
  orbB: { width: 140, height: 140, top: 70, right: 40, opacity: 0.55 },

  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: {
    width: 34, height: 34, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  progressTrack: {
    flex: 1, height: 4, borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: '#fff', borderRadius: 2 },
  progressText: {
    color: 'rgba(255,255,255,0.9)', fontSize: 11, fontWeight: '700', letterSpacing: 0.4,
  },

  heroTitle: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.4 },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.85)', fontSize: 13.5, marginTop: 6, maxWidth: 320, lineHeight: 19,
  },

  scrollContent: { paddingHorizontal: 20, paddingTop: 20 },
  cardsWrap: { gap: 14, marginTop: -30 },

  card: {
    borderRadius: 20, padding: 18, gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 }, elevation: 3,
  },

  sideTabs: { flexDirection: 'row', gap: 8 },
  sideTab: {
    flex: 1, height: 34, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1,
  },
  sideTabText: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },

  preview: {
    width: '100%', height: 220, borderRadius: 14,
    borderWidth: 1, borderStyle: 'dashed', overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  previewImg: { width: '100%', height: '100%' },
  previewEmpty: { alignItems: 'center', gap: 8 },
  previewEmptyText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  removeBtn: {
    position: 'absolute', top: 10, right: 10,
    width: 30, height: 30, borderRadius: 15,
    alignItems: 'center', justifyContent: 'center',
  },

  actions: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1, height: 48, borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  actionText: { fontSize: 13, fontWeight: '700' },

  sectionLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  tips: { gap: 10 },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tipIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  tipText: { fontSize: 13, fontWeight: '600' },

  trustRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  trustText: { flex: 1, fontSize: 11.5, lineHeight: 15.5 },

  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    padding: 10, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth,
  },
  errorText: { fontSize: 12.5, fontWeight: '600', flex: 1 },

  ctaBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingTop: 14, paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cta: {
    height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 }, elevation: 3,
  },
  ctaText: { color: '#fff', fontWeight: '800', fontSize: 14, letterSpacing: 1.2 },
  ctaHelper: { fontSize: 11.5, textAlign: 'center', marginTop: 10, fontWeight: '600' },
});