// src/theme/ThemeProvider.js
import React, { createContext, useContext, useMemo, useState, useCallback } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import { palette, type, space, radius } from './tokens';

const ThemeCtx = createContext(null);

export function ThemeProvider({ children }) {
  const system = useColorScheme();
  const [override, setOverride] = useState(null);
  const mode = override ?? (system === 'dark' ? 'dark' : 'light');

  const value = useMemo(() => ({
    mode,
    isDark: mode === 'dark',
    colors: palette[mode],
    type, space, radius,
    setMode: setOverride,
    toggle: () => setOverride(m => (m ?? mode) === 'dark' ? 'light' : 'dark'),
  }), [mode]);

  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export function useAppTheme() {
  const ctx = useContext(ThemeCtx);
  if (!ctx) throw new Error('useAppTheme must be used inside <ThemeProvider>');
  return ctx;
}