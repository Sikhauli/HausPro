import React from 'react';
import {
  View, StyleSheet, KeyboardAvoidingView, Platform,
  ScrollView, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppTheme } from '../../theme/ThemeProvider';

/**
 * Full-screen centered auth layout.
 *  - Deep navy bg with ambient blue glow at the top (matches reference)
 *  - Content column maxes at 420px and is vertically centered
 *  - Keyboard-aware, scrollable on small screens
 */
export function AuthShell({ children, footer }) {
  const { colors: C } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const columnWidth = Math.min(width - 40, 420);

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      {/* Ambient blue glow — the signature "premium dark" cue */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(59,111,245,0.20)', 'rgba(59,111,245,0.05)', 'transparent']}
        locations={[0, 0.55, 1]}
        style={styles.glow}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: insets.top + 32,
              paddingBottom: insets.bottom + 32,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={{ width: columnWidth }}>
            {children}
            {footer}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 420 },
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
});