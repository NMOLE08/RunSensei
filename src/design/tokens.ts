/** RunSensei's single source of truth for visual styling. */
export const palette = {
  tracker: '#4b593b',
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

/** Scoped to the active Plan training journey; other surfaces keep the app palette. */
export const journey = {
  canvas: '#F2EBDD',
  surface: '#FFFDF8',
  ink: '#202522',
  mutedInk: '#5E665F',
  divider: '#CFC5B4',
  moss: '#65735B',
  coral: '#F16447',
} as const;

export const spacing = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48, section: 40 } as const;
export const radius = { small: 8, medium: 12, large: 18, pill: 999 } as const;
export const premiumRadius = { control: 16, card: 24, hero: 32 } as const;
export const fontFamily = { body: 'Inter', mono: 'IBMPlexMono', display: 'PixelifySans' } as const;
export const typography = {
  hero: { fontSize: 40, lineHeight: 44, letterSpacing: -1.3 },
  title: { fontSize: 28, lineHeight: 34, letterSpacing: -0.7 },
  section: { fontSize: 21, lineHeight: 27, letterSpacing: -0.25 },
  body: { fontSize: 16, lineHeight: 24 },
  small: { fontSize: 14, lineHeight: 20 },
  meta: { fontSize: 11, lineHeight: 16, letterSpacing: 0.8 },
} as const;
export const elevation = {
  card: { shadowColor: '#111612', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.35, shadowRadius: 18, elevation: 2 },
  floating: { shadowColor: '#111612', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.5, shadowRadius: 24, elevation: 7 },
} as const;
export const motion = { quick: 140, standard: 220, relaxed: 360 } as const;
