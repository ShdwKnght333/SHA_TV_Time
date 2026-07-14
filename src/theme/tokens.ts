export const colors = {
  // Dark-first neutrals
  bgBase: '#090D18',
  bgCanvas: '#0E1424',
  surface: '#151F34',
  surfaceMuted: '#1D2A45',
  surfaceElevated: '#253454',
  border: '#324568',
  borderStrong: '#4A638F',

  // Typography
  textPrimary: '#EEF4FF',
  textSecondary: '#A9B8D8',
  textMuted: '#8092BA',
  textOnAccent: '#FFFFFF',

  // Brand + semantic
  accent: '#4FC3F7',
  accentStrong: '#29B6F6',
  accentSoft: '#173A56',
  success: '#31C48D',
  warning: '#F5B942',
  danger: '#F87171',
  dangerSoft: '#4C1F2A',

  // Back-compat aliases
  background: '#090D18',
};

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 28,
  xxl: 36,
};

export const radii = {
  sm: 8,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
};

export const shadows = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 14,
    elevation: 3,
  },
  elevated: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.38,
    shadowRadius: 20,
    elevation: 5,
  },
};

export const typography = {
  title: {
    fontSize: 28,
    fontWeight: '800' as const,
    letterSpacing: 0.2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    letterSpacing: 0.1,
  },
  body: {
    fontSize: 15,
    fontWeight: '500' as const,
    lineHeight: 21,
  },
  caption: {
    fontSize: 12,
    fontWeight: '600' as const,
    letterSpacing: 0.2,
  },
};

export const motion = {
  fast: 120,
  normal: 220,
  slow: 320,
};
