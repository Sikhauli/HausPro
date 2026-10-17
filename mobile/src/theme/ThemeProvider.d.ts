import type { ReactNode } from 'react';

export type ThemeMode = 'light' | 'dark';
export type ThemeColors = Record<string, string>;
export type ThemeScale = Record<string, number>;
export type ThemeTypography = Record<string, Record<string, string | number>>;

export interface AppTheme {
  mode: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  type: ThemeTypography;
  space: ThemeScale;
  radius: ThemeScale;
  setMode: (mode: ThemeMode | null) => void;
  toggle: () => void;
}

export declare function ThemeProvider(props: { children?: ReactNode }): ReactNode;
export declare function useAppTheme(): AppTheme;
