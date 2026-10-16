// src/components/ui/index.js
import React from 'react';
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../theme/ThemeProvider';

/* ---------- helpers ---------- */
export const hexA = (hex, a) => {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  if (!m) return hex;
  return `rgba(${parseInt(m[1],16)},${parseInt(m[2],16)},${parseInt(m[3],16)},${a})`;
};

/* ---------- Screen ---------- */
export function Screen({ children, scroll = false, padded = true, style, contentStyle }) {
  const { colors: C } = useAppTheme();
  const Cmp = scroll ? require('react-native').ScrollView : View;
  return (
    <Cmp
      style={[styles.screen, { backgroundColor: C.bg }, style]}
      contentContainerStyle={scroll ? [{ paddingBottom: 48 }, contentStyle] : undefined}
      showsVerticalScrollIndicator={false}
    >
      <View style={padded && { padding: 20, flex: scroll ? undefined : 1 }}>{children}</View>
    </Cmp>
  );
}

/* ---------- Text ---------- */
export function T({ children, variant = 'body', color, muted, style, ...rest }) {
  const { colors: C, type } = useAppTheme();
  const t = type[variant] || type.body;
  return (
    <Text
      {...rest}
      style={[{
        fontSize: t.size,
        fontWeight: t.weight,
        letterSpacing: t.letterSpacing,
        lineHeight: t.lineHeight,
        color: color || (muted ? C.muted : C.text),
      }, style]}
    >
      {children}
    </Text>
  );
}

/* ---------- Card ---------- */
export function Card({ children, style, elevated = true, ...rest }) {
  const { colors: C, radius } = useAppTheme();
  return (
    <View
      {...rest}
      style={[{
        backgroundColor: C.surface,
        borderRadius: radius.xl,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: C.border,
        padding: 18,
        gap: 14,
        ...(elevated && {
          shadowColor: C.shadow,
          shadowOpacity: 0.06,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
          elevation: 3,
        }),
      }, style]}
    >
      {children}
    </View>
  );
}

/* ---------- Button ---------- */
export function Button({
  children, onPress, variant = 'primary', size = 'md',
  loading = false, disabled = false, icon = null, style = undefined,
}) {
  const { colors: C, radius } = useAppTheme();
  const isOutline = variant === 'outline';
  const isGhost   = variant === 'ghost';
  const isDanger  = variant === 'danger';

  const bg = isOutline || isGhost ? 'transparent'
    : isDanger ? C.danger : C.primary;
  const fg = isOutline || isGhost ? C.text : C.inverse;
  const bd = isOutline ? C.border : isGhost ? 'transparent' : bg;

  const h = size === 'sm' ? 36 : size === 'lg' ? 52 : 44;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={({ pressed }) => [{
        height: h,
        paddingHorizontal: 18,
        borderRadius: radius.lg,
        borderWidth: isOutline ? StyleSheet.hairlineWidth : 0,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: bg,
        borderColor: bd,
        opacity: (disabled || loading) ? 0.45 : pressed ? 0.85 : 1,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      }, style]}
    >
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <>
          {icon}
          <Text style={{
            color: fg, fontSize: 11, fontWeight: '800', letterSpacing: 1.2,
          }}>
            {typeof children === 'string' ? children.toUpperCase() : children}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/* ---------- Field ---------- */
export const Field = React.forwardRef(function Field(
  { label, icon, hint, error, focused, rightAccessory, containerStyle, ...rest },
  ref,
) {
  const { colors: C, radius } = useAppTheme();
  const hasError = !!error;
  return (
    <View style={[{ gap: 7 }, containerStyle]}>
      {!!label && (
        <Text style={{
          fontSize: 10, fontWeight: '800', letterSpacing: 1.4,
          color: hasError ? C.danger : C.muted,
        }}>
          {label}
        </Text>
      )}
      <View style={[{
        height: 50,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        borderRadius: radius.lg,
        backgroundColor: C.surfaceAlt,
        borderWidth: focused ? 1.5 : StyleSheet.hairlineWidth,
        borderColor: hasError ? C.danger : focused ? C.primary : C.border,
      }]}>
        {icon && (
          <Ionicons
            name={icon}
            size={17}
            color={focused ? C.primary : C.muted}
            style={{ marginRight: 10 }}
          />
        )}
        <TextInput
          ref={ref}
          placeholderTextColor={C.faint}
          style={{ flex: 1, fontSize: 13.5, color: C.text, paddingVertical: 0, fontWeight: '500' }}
          {...rest}
        />
        {rightAccessory}
      </View>
      {!!hint && !error && (
        <Text style={{ fontSize: 11, color: C.muted, lineHeight: 15 }}>{hint}</Text>
      )}
      {!!error && (
        <Text style={{ fontSize: 11, color: C.danger, fontWeight: '600', lineHeight: 15 }}>{error}</Text>
      )}
    </View>
  );
});

/* ---------- Badge ---------- */
export function Badge({ children, tone = 'info' }) {
  const { colors: C, radius } = useAppTheme();
  const color = C[tone] || C.info;
  const bg = C[`${tone}Soft`] || hexA(color, 0.12);
  return (
    <View style={{
      alignSelf: 'flex-start',
      paddingHorizontal: 8, paddingVertical: 3,
      borderRadius: radius.pill, backgroundColor: bg,
    }}>
      <Text style={{ fontSize: 9, fontWeight: '800', letterSpacing: 0.8, color }}>
        {String(children).toUpperCase()}
      </Text>
    </View>
  );
}

/* ---------- Divider ---------- */
export function Divider({ style }) {
  const { colors: C } = useAppTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: C.border }, style]} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});