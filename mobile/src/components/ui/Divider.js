// mobile/src/components/ui/Divider.js
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useAppTheme } from '../../theme/ThemeProvider';

export function Divider({ style }) {
  const { colors: C } = useAppTheme();
  return (
    <View
      style={[
        { height: StyleSheet.hairlineWidth, backgroundColor: C.border },
        style,
      ]}
    />
  );
}