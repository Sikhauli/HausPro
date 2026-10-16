// src/components/ui/Stepper.js
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useAppTheme } from '../../theme/ThemeProvider';

export function Stepper({ current, total }) {
  const { colors: C, radius } = useAppTheme();
  const pct = Math.max(0, Math.min(1, current / total)) * 100;

  return (
    <View style={styles.row}>
      <View style={[styles.track, { backgroundColor: C.border, borderRadius: radius.pill }]}>
        <View
          style={[
            styles.fill,
            { backgroundColor: C.primary, width: `${pct}%`, borderRadius: radius.pill },
          ]}
        />
      </View>
      <Text style={[styles.label, { color: C.muted }]}>
        Step {current} of {total}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 3, overflow: 'hidden' },
  fill: { height: '100%' },
  label: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2 },
});