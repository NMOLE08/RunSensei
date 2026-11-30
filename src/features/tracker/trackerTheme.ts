import { colors } from '@/design/tokens';

/** The tracker uses Torto's existing accents against ink-tinted surfaces. */
export const trackerColors = {
  background: '#111612',
  surface: '#202722',
  surfaceRaised: '#2A322B',
  border: '#394239',
  text: colors.onInk,
  muted: '#B8C2B2',
  accent: colors.coral,
  accentSoft: colors.mossWash,
  warning: colors.butter,
  danger: '#FFA58F',
} as const;
