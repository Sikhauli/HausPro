import { useColorScheme } from 'react-native';

export const palettes = {
  light: {
    bg: '#F6F8FB',
    surface: '#FFFFFF',
    surface2: '#F0F3F7',
    text: '#111827',
    muted: '#667085',
    border: '#E3E8EF',
    primary: '#0F766E',
    primary2: '#115E59',
    success: '#15803D',
    warning: '#B45309',
    danger: '#B42318',
    info: '#2563EB',
    inverse: '#FFFFFF',
    overlay: 'rgba(15,23,42,.45)'
  },
  dark: {
    bg: '#080D16',
    surface: '#101824',
    surface2: '#162130',
    text: '#F8FAFC',
    muted: '#94A3B8',
    border: '#243244',
    primary: '#2DD4BF',
    primary2: '#14B8A6',
    success: '#4ADE80',
    warning: '#FBBF24',
    danger: '#FB7185',
    info: '#60A5FA',
    inverse: '#06201D',
    overlay: 'rgba(0,0,0,.62)'
  }
};

export const typography = {
  xs: 10,
  sm: 11,
  md: 12,
  lg: 14,
  xl: 18,
  xxl: 24
};

export function useTheme() {
  const scheme = useColorScheme();
  return palettes[scheme === 'dark' ? 'dark' : 'light'];
}
