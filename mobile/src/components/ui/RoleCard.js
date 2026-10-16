// src/components/ui/RoleCard.js
import React from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../theme/ThemeProvider';
import { withAlpha } from '../../lib/color';

export function RoleCard({
  role,          // { key, title, tagline, description, icon, bullets }
  active,
  busy,
  disabled,
  onPress,
}) {
  const { colors: C, radius, isDark } = useAppTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected: active, disabled }}
      accessibilityLabel={`${role.title}. ${role.tagline}`}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: C.surface,
          borderColor: active ? C.primary : C.border,
          borderWidth: active ? 1.5 : StyleSheet.hairlineWidth,
          borderRadius: radius.xl,
          opacity: disabled && !busy ? 0.55 : 1,
          transform: [{ scale: pressed && !disabled ? 0.99 : 1 }],
        },
      ]}
    >
      {/* Header row */}
      <View style={styles.header}>
        <View
          style={[
            styles.iconWrap,
            {
              backgroundColor: active
                ? withAlpha(C.primary, isDark ? 0.22 : 0.12)
                : C.surfaceAlt,
              borderRadius: radius.md,
            },
          ]}
        >
          <Ionicons
            name={role.icon}
            size={20}
            color={active ? C.primary : C.muted}
          />
        </View>

        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.title, { color: C.text }]}>{role.title}</Text>
          <Text style={[styles.tagline, { color: C.muted }]}>{role.tagline}</Text>
        </View>

        {/* Check bubble */}
        <View
          style={[
            styles.check,
            {
              borderColor: active ? C.primary : C.borderStrong,
              backgroundColor: active ? C.primary : 'transparent',
            },
          ]}
        >
          {active && <Ionicons name="checkmark" size={12} color="#fff" />}
        </View>
      </View>

      {/* Description */}
      <Text style={[styles.desc, { color: C.muted }]}>{role.description}</Text>

      {/* Bullets */}
      <View style={styles.bullets}>
        {role.bullets.map((b) => (
          <View key={b} style={styles.bulletRow}>
            <Ionicons
              name="checkmark-circle"
              size={13}
              color={active ? C.primary : C.muted}
            />
            <Text style={[styles.bulletText, { color: C.textSecondary }]}>
              {b}
            </Text>
          </View>
        ))}
      </View>

      {/* Busy overlay */}
      {busy && (
        <View
          style={[
            styles.busyOverlay,
            { backgroundColor: withAlpha(C.surface, 0.85) },
          ]}
        >
          <ActivityIndicator color={C.primary} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    gap: 12,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  tagline: {
    fontSize: 12,
    fontWeight: '600',
  },
  check: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desc: {
    fontSize: 12.5,
    lineHeight: 17.5,
  },
  bullets: { gap: 7, marginTop: 2 },
  bulletRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bulletText: { fontSize: 12, fontWeight: '600' },
  busyOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});