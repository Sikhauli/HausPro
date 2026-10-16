// src/components/ui/OtpInput.js
import React, { useRef, useImperativeHandle, forwardRef, useCallback } from 'react';
import {
  View, TextInput, Pressable, StyleSheet, Platform,
} from 'react-native';
import { useAppTheme } from '../../theme/ThemeProvider';

const LENGTH = 6;

export const OtpInput = forwardRef(function OtpInput(
  { value, onChange, onComplete, disabled, autoFocus = true, error },
  ref,
) {
  const { colors: C, radius } = useAppTheme();
  const inputs = useRef([]);
  const digits = value.padEnd(LENGTH, ' ').split('').slice(0, LENGTH);

  const focusAt = useCallback((i) => {
    const idx = Math.max(0, Math.min(LENGTH - 1, i));
    inputs.current[idx]?.focus();
  }, []);

  useImperativeHandle(ref, () => ({
    focus: () => focusAt(value.length >= LENGTH ? LENGTH - 1 : value.length),
    clear: () => onChange(''),
  }));

  const handleChange = (raw, index) => {
    const cleaned = raw.replace(/\D/g, '');

    // Handle paste of the full code into one cell
    if (cleaned.length > 1) {
      const next = (value.slice(0, index) + cleaned).slice(0, LENGTH);
      onChange(next);
      if (next.length === LENGTH) {
        onComplete?.(next);
        inputs.current[LENGTH - 1]?.blur();
      } else {
        focusAt(next.length);
      }
      return;
    }

    // Single digit
    const next = value.split('');
    next[index] = cleaned;
    const joined = next.join('').slice(0, LENGTH).replace(/\s/g, '');
    onChange(joined);

    if (cleaned && index < LENGTH - 1) {
      focusAt(index + 1);
    }
    if (joined.length === LENGTH) {
      onComplete?.(joined);
      inputs.current[LENGTH - 1]?.blur();
    }
  };

  const handleKeyPress = (e, index) => {
    if (e.nativeEvent.key === 'Backspace') {
      if (!digits[index].trim() && index > 0) {
        // Move back and delete previous
        const next = value.split('');
        next[index - 1] = '';
        onChange(next.join('').replace(/\s/g, ''));
        focusAt(index - 1);
      } else if (digits[index].trim()) {
        const next = value.split('');
        next[index] = '';
        onChange(next.join('').replace(/\s/g, ''));
      }
    }
  };

  return (
    <View style={styles.row}>
      {Array.from({ length: LENGTH }).map((_, i) => {
        const char = (value[i] || '').trim();
        const isFocused = i === Math.min(value.length, LENGTH - 1) && !char;
        const filled = !!char;
        const isCursorSlot =
          i === Math.min(value.length, LENGTH - 1) && value.length < LENGTH;

        return (
          <Pressable
            key={i}
            onPress={() => focusAt(value.length >= LENGTH ? i : Math.min(i, value.length))}
            style={[
              styles.cell,
              {
                backgroundColor: C.surfaceAlt,
                borderColor: error
                  ? C.danger
                  : isCursorSlot
                  ? C.primary
                  : filled
                  ? C.borderStrong
                  : C.border,
                borderWidth: isCursorSlot || error ? 1.5 : StyleSheet.hairlineWidth,
                borderRadius: radius.lg,
              },
            ]}
          >
            <TextInput
              ref={(el) => (inputs.current[i] = el)}
              value={char}
              onChangeText={(t) => handleChange(t, i)}
              onKeyPress={(e) => handleKeyPress(e, i)}
              onFocus={() => {
                // Snap focus to the next empty slot
                if (i > value.length) focusAt(value.length);
              }}
              keyboardType="number-pad"
              textContentType={Platform.OS === 'ios' ? 'oneTimeCode' : 'none'}
              autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
              maxLength={LENGTH}   // allow paste; the handler truncates
              editable={!disabled}
              autoFocus={autoFocus && i === 0}
              selectionColor={C.primary}
              style={[styles.input, { color: C.text }]}
              caretHidden={false}
            />
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  cell: {
    flex: 1,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    width: '100%',
    height: '100%',
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 0,
    paddingVertical: 0,
  },
});