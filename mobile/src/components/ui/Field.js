// mobile/src/components/ui/Field.js
import React from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../theme/ThemeProvider';

export const Field = React.forwardRef(function Field(
  {
    label,
    icon,
    focused,
    rightAccessory,
    hint,
    error,
    containerStyle,
    style,
    multiline = false,
    minHeight,
    maxHeight,
    ...rest
  },
  ref,
) {
  const { colors: C, radius } = useAppTheme();
  const hasError = !!error;

  const borderColor = hasError ? C.danger : focused ? C.primary : C.border;
  const borderWidth = focused || hasError ? 1.5 : StyleSheet.hairlineWidth;
  const iconColor = hasError ? C.danger : focused ? C.primary : C.muted;

  const wrapHeight = multiline ? undefined : 50;
  const wrapMinHeight = multiline ? (minHeight ?? 120) : undefined;
  const wrapMaxHeight = multiline ? (maxHeight ?? 220) : undefined;

  return (
    <View style={[{ gap: 8 }, containerStyle]}>
      {!!label && (
        <Text
          style={{
            fontSize: 10,
            fontWeight: '800',
            letterSpacing: 1.6,
            color: hasError ? C.danger : focused ? C.text : C.muted,
          }}
        >
          {label}
        </Text>
      )}

      <View
        style={[
          styles.inputWrap,
          multiline && styles.inputWrapMultiline,
          {
            backgroundColor: C.surfaceAlt,
            borderColor,
            borderWidth,
            borderRadius: radius.lg,
            height: wrapHeight,
            minHeight: wrapMinHeight,
            maxHeight: wrapMaxHeight,
          },
        ]}
      >
        {icon && (
          <Ionicons
            name={icon}
            size={16}
            color={iconColor}
            style={{
              marginRight: 10,
              marginTop: multiline ? 14 : 0,
              alignSelf: multiline ? 'flex-start' : 'center',
            }}
          />
        )}
        <TextInput
          ref={ref}
          multiline={multiline}
          placeholderTextColor={C.faint}
          selectionColor={C.primary}
          textAlignVertical={multiline ? 'top' : 'center'}
          style={[
            styles.input,
            multiline && styles.inputMultiline,
            { color: C.text },
            style,
          ]}
          {...rest}
        />
        {rightAccessory && (
          <View style={multiline && { marginTop: 14 }}>
            {rightAccessory}
          </View>
        )}
      </View>

      {!!hint && !error && (
        <Text style={{ fontSize: 11, color: C.muted, lineHeight: 15 }}>{hint}</Text>
      )}
      {!!error && (
        <Text style={{ fontSize: 11, color: C.danger, fontWeight: '600', lineHeight: 15 }}>
          {error}
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  inputWrap: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  inputWrapMultiline: {
    alignItems: 'flex-start',
    paddingVertical: 12,
    paddingTop: 14,
  },
  input: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
    paddingVertical: 0,
  },
  inputMultiline: {
    paddingTop: 0,
    paddingBottom: 0,
    minHeight: 96,
  },
});