// mobile/src/components/ui/Badge.js
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { withAlpha } from '../../lib/color';

export function Badge({ children, tone = 'info' }) {
  const { colors: C, radius } = useAppTheme();
  const color = C[tone] || C.info;
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: radius.pill,
        backgroundColor: withAlpha(color, 0.12),
      }}
    >
      <Text style={{ fontSize: 9, fontWeight: '800', letterSpacing: 0.8, color }}>
        {String(children).toUpperCase()}
      </Text>
    </View>
  );
}