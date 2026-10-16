// src/components/ui/StatusPill.js
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { withAlpha } from '../../lib/color';

/**
 * Tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral'
 */
export function StatusPill({ tone = 'neutral', label }) {
  const { colors: C, radius, isDark } = useAppTheme();

  const colorMap = {
    success: C.success,
    warning: C.warning,
    danger:  C.danger,
    info:    C.info,
    neutral: C.muted,
  };
  const color = colorMap[tone] || C.muted;

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: withAlpha(color, isDark ? 0.16 : 0.10),
          borderColor: withAlpha(color, 0.28),
          borderRadius: radius.pill,
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.label, { color }]}>
        {String(label).toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 5, height: 5, borderRadius: 3 },
  label: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
});