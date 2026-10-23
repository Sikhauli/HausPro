import type { ReactElement, ReactNode } from 'react';
import { palette, type as typeScale, space, radius } from './tokens';

export type AppThemeMode = 'light' | 'dark';
export type AppTheme = {
  mode: AppThemeMode;
  isDark: boolean;
  colors: typeof palette.light;
  type: typeof typeScale;
  space: typeof space;
  radius: typeof radius;
  setMode: (mode: AppThemeMode | null) => void;
  toggle: () => void;
};

export function ThemeProvider(props: { children?: ReactNode }): ReactElement;
export function useAppTheme(): AppTheme;
