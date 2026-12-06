import type { TextStyle, ViewStyle } from 'react-native';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ColorScheme = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  surfaceStrong: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textSubtle: string;
  primary: string;
  primaryPressed: string;
  primaryText: string;
  primarySoft: string;
  primaryBorder: string;
  onPrimary: string;
  safe: string;
  safeSoft: string;
  safeBorder: string;
  warning: string;
  warningSoft: string;
  warningBorder: string;
  critical: string;
  criticalStrong: string;
  criticalSoft: string;
  criticalBorder: string;
  info: string;
  infoSoft: string;
  infoBorder: string;
  neutralSoft: string;
  overlay: string;
  scrim: string;
  tabBar: string;
  tabBarBorder: string;
  shadow: string;
  skeleton: string;
}

export interface MapColors {
  background: string;
  land: string;
  block: string;
  blockAlt: string;
  road: string;
  roadCasing: string;
  roadLabel: string;
  water: string;
  park: string;
  parkEdge: string;
  grid: string;
  trailStart: string;
  meshNode: string;
}

export interface ThemeShadows {
  card: ViewStyle;
  floating: ViewStyle;
  tabBar: ViewStyle;
}

export interface Theme {
  scheme: ColorScheme;
  isDark: boolean;
  colors: ThemeColors;
  map: MapColors;
  shadows: ThemeShadows;
}

const lightColors: ThemeColors = {
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  surfaceStrong: '#E2E8F0',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  textSubtle: '#94A3B8',
  primary: '#0D9488',
  primaryPressed: '#0F766E',
  primaryText: '#0F766E',
  primarySoft: '#CCFBF1',
  primaryBorder: '#5EEAD4',
  onPrimary: '#FFFFFF',
  safe: '#10B981',
  safeSoft: '#D1FAE5',
  safeBorder: '#6EE7B7',
  warning: '#F59E0B',
  warningSoft: '#FEF3C7',
  warningBorder: '#FCD34D',
  critical: '#EF4444',
  criticalStrong: '#DC2626',
  criticalSoft: '#FEE2E2',
  criticalBorder: '#FCA5A5',
  info: '#0284C7',
  infoSoft: '#E0F2FE',
  infoBorder: '#7DD3FC',
  neutralSoft: '#F1F5F9',
  overlay: 'rgba(15, 23, 42, 0.55)',
  scrim: 'rgba(15, 23, 42, 0.4)',
  tabBar: 'rgba(255, 255, 255, 0.97)',
  tabBarBorder: '#E2E8F0',
  shadow: '#0F172A',
  skeleton: '#E2E8F0',
};

const darkColors: ThemeColors = {
  background: '#0F172A',
  surface: '#1E293B',
  surfaceElevated: '#243449',
  surfaceMuted: '#172033',
  surfaceStrong: '#334155',
  border: '#334155',
  borderStrong: '#475569',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  textSubtle: '#64748B',
  primary: '#0D9488',
  primaryPressed: '#0F766E',
  primaryText: '#2DD4BF',
  primarySoft: 'rgba(13, 148, 136, 0.18)',
  primaryBorder: 'rgba(45, 212, 191, 0.45)',
  onPrimary: '#FFFFFF',
  safe: '#34D399',
  safeSoft: 'rgba(16, 185, 129, 0.16)',
  safeBorder: 'rgba(52, 211, 153, 0.4)',
  warning: '#FBBF24',
  warningSoft: 'rgba(245, 158, 11, 0.16)',
  warningBorder: 'rgba(251, 191, 36, 0.4)',
  critical: '#F87171',
  criticalStrong: '#EF4444',
  criticalSoft: 'rgba(239, 68, 68, 0.18)',
  criticalBorder: 'rgba(248, 113, 113, 0.42)',
  info: '#38BDF8',
  infoSoft: 'rgba(14, 165, 233, 0.16)',
  infoBorder: 'rgba(56, 189, 248, 0.4)',
  neutralSoft: 'rgba(148, 163, 184, 0.12)',
  overlay: 'rgba(2, 6, 23, 0.7)',
  scrim: 'rgba(2, 6, 23, 0.5)',
  tabBar: 'rgba(15, 23, 42, 0.97)',
  tabBarBorder: '#1E293B',
  shadow: '#000000',
  skeleton: '#334155',
};

const lightMap: MapColors = {
  background: '#EAF0F5',
  land: '#F1F5F9',
  block: '#E2E8F0',
  blockAlt: '#E8EEF5',
  road: '#FFFFFF',
  roadCasing: '#CBD5E1',
  roadLabel: '#64748B',
  water: '#BAE6FD',
  park: '#D1FAE5',
  parkEdge: '#A7F3D0',
  grid: 'rgba(100, 116, 139, 0.12)',
  trailStart: 'rgba(13, 148, 136, 0.15)',
  meshNode: '#0EA5E9',
};

const darkMap: MapColors = {
  background: '#0B1526',
  land: '#0F1D31',
  block: '#1B2C44',
  blockAlt: '#17283E',
  road: '#23374F',
  roadCasing: '#0B1526',
  roadLabel: '#7C93AE',
  water: '#0C3A4A',
  park: '#0C3B33',
  parkEdge: '#115E52',
  grid: 'rgba(148, 163, 184, 0.08)',
  trailStart: 'rgba(13, 148, 136, 0.2)',
  meshNode: '#38BDF8',
};

function makeShadows(isDark: boolean): ThemeShadows {
  const color = isDark ? '#000000' : '#0F172A';
  return {
    card: {
      shadowColor: color,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: isDark ? 0.28 : 0.06,
      shadowRadius: 20,
      elevation: 2,
    },
    floating: {
      shadowColor: color,
      shadowOffset: { width: 0, height: 16 },
      shadowOpacity: isDark ? 0.4 : 0.14,
      shadowRadius: 30,
      elevation: 10,
    },
    tabBar: {
      shadowColor: color,
      shadowOffset: { width: 0, height: -6 },
      shadowOpacity: isDark ? 0.3 : 0.05,
      shadowRadius: 18,
      elevation: 12,
    },
  };
}

export function createTheme(scheme: ColorScheme): Theme {
  const isDark = scheme === 'dark';
  return {
    scheme,
    isDark,
    colors: isDark ? darkColors : lightColors,
    map: isDark ? darkMap : lightMap,
    shadows: makeShadows(isDark),
  };
}

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 26,
  pill: 999,
} as const;

export const typography: Record<
  | 'display'
  | 'title'
  | 'heading'
  | 'subheading'
  | 'body'
  | 'bodyStrong'
  | 'label'
  | 'caption'
  | 'micro'
  | 'numericHero'
  | 'numericLarge'
  | 'numericMedium',
  TextStyle
> = {
  display: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700',
    letterSpacing: -1.3,
  },
  title: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: -0.8,
  },
  heading: {
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  subheading: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400',
  },
  bodyStrong: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    letterSpacing: 0.05,
  },
  micro: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  numericHero: {
    fontSize: 40,
    lineHeight: 44,
    fontWeight: '700',
    letterSpacing: -1.6,
    fontVariant: ['tabular-nums'],
  },
  numericLarge: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  numericMedium: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
  },
};

export const tabularNums: TextStyle = {
  fontVariant: ['tabular-nums'],
};

export const brandGradient = ['#0D9488', '#0F766E'] as const;
export const darkGrade = ['#0F172A', '#020617'] as const;
export const emergencyGradient = ['#450A0A', '#270A12', '#0F172A'] as const;
