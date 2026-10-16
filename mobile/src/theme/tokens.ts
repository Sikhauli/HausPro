// src/theme/tokens.js
export const palette = {
  light: {
    bg: '#F7F8FC', surface: '#FFFFFF', surfaceAlt: '#F0F3FA', surfaceSunken: '#E9EDF6',
    text: '#101828', textSecondary: '#475467', muted: '#667085', faint: '#98A2B3',
    border: '#E4E7EC', borderStrong: '#D0D5DD',
    primary: '#315FEA', primaryDeep: '#244BC2', primarySoft: 'rgba(49,95,234,0.10)',
    success: '#12B76A', successSoft: 'rgba(18,183,106,0.10)',
    warning: '#DC6803', warningSoft: 'rgba(220,104,3,0.10)',
    danger: '#D92D20', dangerSoft: 'rgba(217,45,32,0.10)',
    info: '#1570EF', infoSoft: 'rgba(21,112,239,0.10)',
    overlay: 'rgba(16,24,40,0.55)', inverse: '#FFFFFF', shadow: '#101828',
  },

  dark: {
    // Midnight navy ladder (matches reference)
    bg:           '#0A0E1A',   // page background
    surface:      '#0F1424',   // card background
    surfaceAlt:   '#141A2E',   // input background (slightly lifted)
    surfaceSunken:'#0B0F1C',

    // Ink
    text:         '#F4F6FB',
    textSecondary:'#A8B0C2',
    muted:        '#7A8399',
    faint:        '#4A5368',

    // Lines (very subtle in reference)
    border:       '#1E2538',
    borderStrong: '#2A3348',

    // Electric blue accent — this is THE signature color of the reference
    primary:      '#3B6FF5',
    primaryDeep:  '#2E5BE0',
    primarySoft:  'rgba(59,111,245,0.14)',

    success:      '#34D399',
    successSoft:  'rgba(52,211,153,0.12)',
    warning:      '#FBBF24',
    warningSoft:  'rgba(251,191,36,0.12)',
    danger:       '#F87171',
    dangerSoft:   'rgba(248,113,113,0.12)',
    info:         '#60A5FA',
    infoSoft:     'rgba(96,165,250,0.12)',

    overlay:      'rgba(0,0,0,0.7)',
    inverse:      '#FFFFFF',
    shadow:       '#000000',
  },
};

// Type scale — smaller than before to match reference
export const type = {
  display: { size: 30, weight: '800', letterSpacing: -0.9, lineHeight: 34 },
  h1:      { size: 22, weight: '800', letterSpacing: -0.5, lineHeight: 26 },
  h2:      { size: 15, weight: '700', letterSpacing: -0.2, lineHeight: 19 },
  h3:      { size: 13, weight: '700', letterSpacing: -0.1, lineHeight: 17 },
  body:    { size: 13, weight: '500', letterSpacing: 0,    lineHeight: 18 },
  bodySm:  { size: 12, weight: '500', letterSpacing: 0,    lineHeight: 16 },
  label:   { size: 10, weight: '800', letterSpacing: 1.6,  lineHeight: 12 },
  caption: { size: 11, weight: '500', letterSpacing: 0.1,  lineHeight: 14 },
  micro:   { size: 9,  weight: '700', letterSpacing: 1.1,  lineHeight: 11 },
};

export const space = { xxs:2, xs:4, sm:6, md:8, lg:12, xl:16, xxl:20, xxxl:24, huge:32, mega:40 };
export const radius = { xs:6, sm:8, md:10, lg:14, xl:18, xxl:22, pill:999 };

export const SP = { 1: 2, 2: 4, 3: 6, 4: 8, 5: 12, 6: 16, 7: 20, 8: 24, 9: 32 };
export const R  = { sm: 8, md: 10, lg: 14, xl: 18, pill: 999 };
export const T  = {
  h2:      { s: 20, w: '800', tk: -0.4, lh: 26 },
  h3:      { s: 16, w: '700', tk: -0.2, lh: 22 },
  h4:      { s: 14, w: '700', tk: -0.1, lh: 19 },
  body:    { s: 13, w: '500', tk:  0,   lh: 18 },
  caption: { s: 11, w: '500', tk:  0.1, lh: 15 },
  label:   { s: 10, w: '800', tk:  1.4, lh: 13 },
  micro:   { s: 9,  w: '700', tk:  1.4, lh: 12 },
  price:   { s: 20, w: '800', tk: -0.4, lh: 24 },
};
export const ELEV = {
  card: { shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
};