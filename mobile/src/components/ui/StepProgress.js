// src/components/ui/StepProgress.js
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export function StepProgress({ current, total, light = true }) {
  const pct = Math.max(0, Math.min(1, current / total)) * 100;
  const track = light ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.08)';
  const fill  = light ? '#fff' : 'rgba(0,0,0,0.6)';
  const label = light ? 'rgba(255,255,255,0.9)' : 'rgba(0,0,0,0.6)';

  return (
    <View style={styles.row}>
      <View style={[styles.track, { backgroundColor: track }]}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: fill }]} />
      </View>
      <Text style={[styles.label, { color: label }]}>
        Step {current} of {total}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
});