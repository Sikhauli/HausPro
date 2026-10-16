// mobile/src/components/ui/Screen.js
import React from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { useAppTheme } from '../../theme/ThemeProvider';

export function Screen({
  children,
  scroll = false,
  padded = true,
  style,
  contentStyle,
}) {
  const { colors: C } = useAppTheme();

  if (scroll) {
    return (
      <ScrollView
        style={[styles.root, { backgroundColor: C.bg }, style]}
        contentContainerStyle={[{ paddingBottom: 48 }, contentStyle]}
        showsVerticalScrollIndicator={false}
      >
        <View style={padded && styles.padded}>{children}</View>
      </ScrollView>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: C.bg }, style]}>
      <View style={[padded && styles.padded, { flex: 1 }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  padded: { padding: 20 },
});