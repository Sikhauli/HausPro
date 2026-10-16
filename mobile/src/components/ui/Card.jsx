// mobile/src/components/ui/Card.js
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useAppTheme } from '../../theme/ThemeProvider';

export function Card({ children, style, elevated = true, ...rest }) {
  const { colors: C, radius } = useAppTheme();
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: C.surface,
          borderRadius: radius.xl,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: C.border,
          padding: 18,
          gap: 14,
          ...(elevated && {
            shadowColor: '#000',
            shadowOpacity: 0.06,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 8 },
            elevation: 3,
          }),
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}