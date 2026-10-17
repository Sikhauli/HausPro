import type { ReactElement, ReactNode } from 'react';
import { palette, type as typeScale, space, radius } from './tokens';

export type ThemeMode = 'light' | 'dark';

export interface AppThemeValue {
  mode: ThemeMode;
  isDark: boolean;
  colors: typeof palette.light;
  type: typeof typeScale;
  space: typeof space;
  radius: typeof radius;
  setMode: (mode: ThemeMode | null) => void;
  toggle: () => void;
}

export function ThemeProvider(props: { children: ReactNode }): ReactElement;
export function useAppTheme(): AppThemeValue;
