// app/(onboarding)/verify/_kit.js
//
// Shared visual kit for the KYC flow: ID upload → selfie → phone OTP → skills → review.
// Every screen in app/(onboarding)/verify/ imports from here so the flow looks
// like one product. Also reused (optionally) by auth + onboarding gate screens.

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

/* -------------------------------------------------------------------------- */
/*                                    Hero                                    */
/* -------------------------------------------------------------------------- */

export function Hero({
  C,
  isDark,
  insets,
  height,
  step,
  total,
  title,
  subtitle,
  onBack,
}) {
  const progress = Math.max(0, Math.min(100, (step / total) * 100));
  const heroMinHeight = Math.max(200, height * 0.26);

  return (
    <LinearGradient
      colors={
        isDark
          ? [C.primary, '#0B1220']
          : [C.primary, shade(C.primary, -0.25)]
      }
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.hero,
        {
          paddingTop: insets.top + 20,
          minHeight: heroMinHeight,
        },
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
        {!!subtitle && <Text style={styles.heroSubtitle}>{subtitle}</Text>}
      </View>
    </LinearGradient>
  );
}

/* -------------------------------------------------------------------------- */
/*                                 StickyCTA                                  */
/* -------------------------------------------------------------------------- */

export function StickyCTA({
  C,
  insets,
  label,
  onPress,
  disabled,
  loading,
  helper,
}) {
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
        accessibilityState={{ disabled: !enabled, busy: !!loading }}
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

/* -------------------------------------------------------------------------- */
/*                                  ErrorBox                                  */
/* -------------------------------------------------------------------------- */

export function ErrorBox({ C, message }) {
  if (!message) return null;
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

/* -------------------------------------------------------------------------- */
/*                                 TrustLine                                  */
/* -------------------------------------------------------------------------- */

export function TrustLine({ C, text }) {
  return (
    <View style={styles.trustRow}>
      <Ionicons name="shield-checkmark" size={13} color={C.muted} />
      <Text style={[styles.trustText, { color: C.muted }]}>{text}</Text>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*                             Color utilities                                */
/* -------------------------------------------------------------------------- */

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
/*                                   Styles                                   */
/* -------------------------------------------------------------------------- */

export const styles = StyleSheet.create({
  root: { flex: 1 },

  /* hero */
  hero: {
    paddingHorizontal: 24,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  orb: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  orbA: { width: 220, height: 220, top: -70, right: -60 },
  orbB: { width: 140, height: 140, top: 70, right: 40, opacity: 0.55 },

  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  progressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.25)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#fff',
    borderRadius: 2,
  },
  progressText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },

  heroTitle: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13.5,
    marginTop: 6,
    maxWidth: 320,
    lineHeight: 19,
  },

  /* body */
  scrollContent: { paddingHorizontal: 20, paddingTop: 20 },
  cardsWrap: { gap: 14, marginTop: -30 },

  card: {
    borderRadius: 20,
    padding: 18,
    gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },

  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },

  /* preview (used by ID + selfie) */
  preview: {
    width: '100%',
    height: 220,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImg: { width: '100%', height: '100%' },
  previewEmpty: { alignItems: 'center', gap: 8 },
  previewEmptyText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  removeBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* action buttons (Take photo, Choose from library, etc.) */
  actionBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionText: { fontSize: 13, fontWeight: '700' },

  /* tips */
  tips: { gap: 10 },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tipIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipText: { fontSize: 13, fontWeight: '600', flex: 1 },

  /* trust */
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
  },
  trustText: { flex: 1, fontSize: 11.5, lineHeight: 15.5 },

  /* error */
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorText: { fontSize: 12.5, fontWeight: '600', flex: 1 },

  /* sticky cta */
  ctaBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 14,
    paddingHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cta: {
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  ctaText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 14,
    letterSpacing: 1.2,
  },
  ctaHelper: {
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 10,
    fontWeight: '600',
  },
});