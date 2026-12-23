/** RunSensei's single source of truth for visual styling. */
export const palette = {
  tracker: '#263426',
  trackerSurface: '#202722',
  trackerRaised: '#2A322B',
  yellow: '#F9D442',
  orange: '#F16447',
  offWhite: '#FFFDF8',
  muted: '#B8C2B2',
  // Legacy names kept for compatibility.
  ivory: '#111612',
  ink: '#FFFDF8',
  moss: '#F9D442',
  coral: '#F16447',
  butter: '#F9D442',
  white: '#202722',
} as const;

export const colors = {
  canvas: palette.tracker,
  canvasRaised: palette.trackerRaised,
  surface: palette.trackerSurface,
  surfaceMuted: '#1A201B',
  ink: palette.offWhite,
  mutedInk: palette.muted,
  subtleInk: '#8A9486',
  divider: '#2E362F',
  dividerStrong: '#3B453D',
  moss: palette.moss,
  mossDark: '#C9A92E',
  mossWash: '#2C2716',
  coral: palette.coral,
  coralDark: '#C94A34',
  coralWash: '#34211B',
  butter: palette.butter,
  butterWash: '#332D16',
  onInk: '#111612',
  onAccent: '#111612',
  error: palette.orange,
  errorWash: '#34211B',
  success: palette.yellow,
  successWash: '#332D16',
  warning: palette.yellow,
  warningWash: '#332D16',
  inactive: '#6F7A69',
  focus: palette.orange,
  overlay: 'rgba(17, 22, 18, 0.72)',
  periwinkle: palette.orange,
  accentInk: palette.yellow,
  accentWash: '#34211B',
} as const;

export const journey = {
  horizontalInset: 20,
  canvas: 'rgba(45,61,45,0.84)',
  surface: 'rgba(28,43,32,0.83)',
  ink: '#FFFDF8',
  mutedInk: '#CFD8C8',
  divider: '#667460',
  moss: '#DFECA7',
  coral: '#FFAB8E',
} as const;

export const spacing = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48, section: 40 } as const;
export const radius = { small: 8, medium: 12, large: 18, pill: 999 } as const;
export const premiumRadius = { control: 16, card: 24, hero: 32 } as const;
export const fontFamily = {
  regular: 'BeVietnamPro-Regular',
  medium: 'BeVietnamPro-Medium',
  semiBold: 'BeVietnamPro-SemiBold',
  bold: 'BeVietnamPro-Bold',
} as const;

export const typography = {
  hero: { fontSize: 32, lineHeight: 40, letterSpacing: -1, fontWeight: '700' },
  title: { fontSize: 28, lineHeight: 34, letterSpacing: -0.7, fontWeight: '600' },
  section: { fontSize: 20, lineHeight: 27, letterSpacing: -0.4, fontWeight: '600' },
  workout: { fontSize: 18, lineHeight: 24, letterSpacing: -0.3, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  coach: { fontSize: 15, lineHeight: 23, fontWeight: '400' },
  button: { fontSize: 16, lineHeight: 22, letterSpacing: -0.2, fontWeight: '600' },
  small: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  meta: { fontSize: 11, lineHeight: 16, letterSpacing: 1.2, fontWeight: '600' },
  metric: { fontSize: 34, lineHeight: 42, letterSpacing: -1.4, fontWeight: '700' },
  timer: { fontSize: 56, lineHeight: 68, letterSpacing: -2, fontWeight: '700' },
  unit: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
} as const;
export const elevation = {
  card: { shadowColor: '#111612', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.35, shadowRadius: 18, elevation: 2 },
  floating: { shadowColor: '#111612', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.5, shadowRadius: 24, elevation: 7 },
} as const;
export const motion = { quick: 140, standard: 220, relaxed: 360 } as const;

export const glass = {
  gradient: 'linear-gradient(160deg, #586352 0%, #3e4a3a 43%, #192b21 100%)',
  sheen: 'linear-gradient(160deg, rgba(255,255,230,0.17), rgba(255,255,255,0.02) 75%)',
  surface: 'rgba(28,43,32,0.80)',
  edge: 'rgba(227,240,215,0.23)',
  highlight: 'rgba(246,252,229,0.42)',
  accent: '#dfeca7',
} as const;
