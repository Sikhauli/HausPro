// mobile/src/components/ui/TextLabel.js
import React from 'react';
import { Text } from 'react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { T as TYPE } from '../../theme/tokens';

/**
 * TextLabel
 * variant: 'h2' | 'h3' | 'h4' | 'body' | 'caption' | 'label' | 'micro' | 'price'
 */
export function TextLabel({
  children,
  variant = 'body',
  color,
  muted = false,
  style,
  ...rest
}) {
  const { colors: C } = useAppTheme();
  const t = TYPE[variant] || TYPE.body;
  return (
    <Text
      {...rest}
      style={[
        {
          fontSize: t.size,
          fontWeight: t.weight,
          letterSpacing: t.tracking,
          lineHeight: t.lineHeight,
          color: color || (muted ? C.muted : C.text),
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}