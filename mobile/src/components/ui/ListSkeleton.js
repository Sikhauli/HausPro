import React from 'react';
import { View } from 'react-native';
import { useAppTheme } from '../../theme/ThemeProvider';

/**
 * Stable placeholder shapes keep list geometry in place while the first
 * request loads, avoiding a spinner-to-card layout jump.
 */
export default function ListSkeleton({ rows = 4, variant = 'cards' }) {
  const { colors: C, radius } = useAppTheme();
  const count = Math.max(1, Math.min(8, rows));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading content"
      style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20, gap: 12 }}
    >
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          style={{
            padding: 16,
            gap: 10,
            backgroundColor: C.surface,
            borderWidth: 1,
            borderColor: C.border,
            borderRadius: radius.xl,
          }}
        >
          {variant === 'timeline' && (
            <View style={{ height: 8, width: '30%', borderRadius: 4, backgroundColor: C.surfaceAlt, marginBottom: 2 }} />
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 38, height: 38, borderRadius: radius.md, backgroundColor: C.surfaceAlt }} />
            <View style={{ flex: 1, gap: 7 }}>
              <View style={{ height: 12, width: '64%', borderRadius: 4, backgroundColor: C.surfaceAlt }} />
              <View style={{ height: 9, width: '42%', borderRadius: 4, backgroundColor: C.surfaceAlt }} />
            </View>
            <View style={{ height: 20, width: 62, borderRadius: radius.pill, backgroundColor: C.surfaceAlt }} />
          </View>
          <View style={{ height: 9, width: '92%', borderRadius: 4, backgroundColor: C.surfaceAlt, marginTop: 5 }} />
          <View style={{ height: 9, width: '71%', borderRadius: 4, backgroundColor: C.surfaceAlt }} />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <View style={{ height: 8, width: 76, borderRadius: 4, backgroundColor: C.surfaceAlt }} />
            <View style={{ height: 8, width: 54, borderRadius: 4, backgroundColor: C.surfaceAlt }} />
          </View>
        </View>
      ))}
    </View>
  );
}
