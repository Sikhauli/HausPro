// mobile/src/components/ui/Button.js
import React from 'react';
import { Pressable, Text, ActivityIndicator, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../theme/ThemeProvider';

/**
 * Button
 * variant: 'primary' | 'outline' | 'ghost' | 'danger'
 * size:    'sm' | 'md' | 'lg'
 */
export function Button({
  children,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  iconPosition = 'right',
  style,
}) {
  const { colors: C, radius } = useAppTheme();
  const interactive = !disabled && !loading;

  const height = size === 'sm' ? 38 : size === 'lg' ? 54 : 48;

  // Resolve palette
  let bg = C.primary;
  let fg = C.inverse || '#fff';
  let border = 'transparent';

  if (variant === 'outline') {
    bg = 'transparent';
    fg = C.text;
    border = C.borderStrong || C.border;
  } else if (variant === 'ghost') {
    bg = 'transparent';
    fg = C.text;
    border = 'transparent';
  } else if (variant === 'danger') {
    bg = C.danger;
    fg = C.inverse || '#fff';
  } else {
    // primary — dim when disabled
    if (!interactive) bg = C.primarySoft || C.border;
  }

  const textColor = interactive ? fg : (variant === 'primary' ? fg : C.muted);
  const borderColor = interactive ? border : C.border;

  return (
    <Pressable
      onPress={onPress}
      disabled={!interactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: !interactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        {
          height,
          backgroundColor: bg,
          borderColor,
          borderWidth: variant === 'outline' ? StyleSheet.hairlineWidth : 0,
          borderRadius: radius.lg,
          opacity: !interactive ? 0.55 : pressed ? 0.9 : 1,
          transform: [{ scale: pressed && interactive ? 0.985 : 1 }],
          // Glow only on live primary
          shadowColor: C.primary,
          shadowOpacity: variant === 'primary' && interactive ? 0.30 : 0,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 8 },
          elevation: variant === 'primary' && interactive ? 4 : 0,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <View style={styles.row}>
          {icon && iconPosition === 'left' && (
            <Ionicons name={icon} size={15} color={textColor} style={{ marginRight: 8 }} />
          )}
          <Text style={[styles.label, { color: textColor }]}>
            {typeof children === 'string' ? children.toUpperCase() : children}
          </Text>
          {icon && iconPosition === 'right' && (
            <Ionicons name={icon} size={15} color={textColor} style={{ marginLeft: 8 }} />
          )}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { fontSize: 12.5, fontWeight: '800', letterSpacing: 1.2 },
});