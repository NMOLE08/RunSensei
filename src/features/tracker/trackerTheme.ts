import { colors, palette } from '@/design/tokens';

/** The tracker uses Torto's shared dark surfaces with yellow/orange accents. */
export const trackerColors = {
  background: palette.tracker,
  surface: palette.trackerSurface,
  surfaceRaised: palette.trackerRaised,
  border: colors.dividerStrong,
  text: palette.offWhite,
  muted: palette.muted,
  accent: palette.orange,
  accentSoft: palette.yellow,
  warning: palette.yellow,
  danger: palette.orange,
} as const;
