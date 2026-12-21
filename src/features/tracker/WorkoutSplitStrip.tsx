import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design/components';
import type { LiveRunMetrics } from '@/domain/tracking/liveRunMetrics';
import type { UnitSystem } from '@/domain/training/entities';
import { currentSplitPaceSecondsPerKm, recentCompletedSplits } from '@/features/execution/liveWorkoutPresentation';
import { formatTrackerPace, paceUnit } from './trackerFormatting';
import { trackerColors as c } from './trackerTheme';

type SplitSlot = {
  kilometre: number;
  kind: 'complete' | 'current' | 'next';
  pace: number | null;
  hasGap?: boolean;
  distanceMeters?: number;
};

export const WorkoutSplitStrip = memo(function WorkoutSplitStrip({ metrics, timerOnly, updating, units, light = false }: {
  light?: boolean;
  metrics: LiveRunMetrics;
  timerOnly: boolean;
  updating: boolean;
  units: UnitSystem;
}) {
  const styles = light ? lightStyles : defaultStyles;
  if (timerOnly) return null;
  const completed = recentCompletedSplits(metrics.completedKmSplits);
  if (completed === null) return null;

  const partial = metrics.currentPartialKm;
  const currentKm = partial?.kilometre ?? (completed.at(-1)?.kilometre ?? 0) + 1;
  const currentPace = updating ? null : currentSplitPaceSecondsPerKm(metrics);
  const slots: SplitSlot[] = [
    ...completed.slice(light ? -3 : -2).map((split): SplitSlot => ({
      kilometre: split.kilometre,
      kind: 'complete',
      pace: split.paceSecPerKm,
      hasGap: split.gpsCoverage === 'gaps',
    })),
    { kilometre: currentKm, kind: 'current', pace: currentPace, distanceMeters: partial?.distanceMeters, hasGap: partial?.gpsCoverage === 'gaps' },
  ];
  if (!light || completed.length === 0) slots.push({ kilometre: currentKm + 1, kind: 'next', pace: null });
  if (completed.length === 0) slots.push({ kilometre: currentKm + 2, kind: 'next', pace: null });
  const fastest = Math.min(...slots.map(slot => slot.pace ?? Infinity));

  return <View style={styles.strip} testID="workout-split-strip">
    <View style={styles.heading}>
      <AppText style={styles.title}>Kilometre splits</AppText>
      <AppText style={styles.unit}>{paceUnit(units)}</AppText>
    </View>
    <View style={styles.chart}>
      {slots.map(slot => {
        const current = slot.kind === 'current';
        const pace = formatTrackerPace(slot.pace, units);
        const height = slot.pace === null ? 9 : Math.max(16, Math.round((light ? 84 : 56) * fastest / slot.pace));
        const progress = Math.round(Math.max(0, Math.min(1000, slot.distanceMeters ?? 0)));
        const label = `Kilometre ${slot.kilometre}, ${slot.kind === 'next' ? 'upcoming' : current ? `in progress, ${progress} metres recorded` : 'completed'}, ${slot.pace === null ? 'pace unavailable' : `${pace} ${paceUnit(units)}`}${slot.hasGap ? ', GPS gap' : ''}`;
        return <View key={slot.kilometre} accessible accessibilityLabel={label} style={styles.column}>
          <AppText numberOfLines={1} style={[styles.pace, current && styles.currentPace]}>{slot.kind === 'next' ? ' ' : pace}</AppText>
          <View style={styles.track}>
            <View style={[styles.bar, { height }, slot.kind === 'complete' && styles.complete, current && styles.current, slot.hasGap && styles.gap]} />
          </View>
          <View style={[styles.marker, current && styles.currentMarker]} />
          <AppText numberOfLines={1} style={[styles.kilometre, current && styles.currentPace]}>km {slot.kilometre}</AppText>
        </View>;
      })}
    </View>
    {slots.some(slot => slot.hasGap) && <AppText style={styles.gapNote}>GPS gaps can affect split pace.</AppText>}
  </View>;
});

const defaultStyles = StyleSheet.create({
  strip: { gap: 9 },
  heading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  title: { color: c.text, fontSize: 15, fontWeight: '800', flexShrink: 1 },
  unit: { color: c.muted, fontSize: 12 },
  chart: { flexDirection: 'row', gap: 7 },
  column: { flex: 1, minWidth: 0, gap: 3, alignItems: 'stretch' },
  track: { height: 56, justifyContent: 'flex-end' },
  pace: { color: c.text, textAlign: 'center', fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  currentPace: { color: c.accentSoft },
  bar: { borderRadius: 5, backgroundColor: c.surfaceRaised },
  complete: { backgroundColor: c.muted },
  current: { backgroundColor: c.accent },
  gap: { borderColor: c.warning, borderWidth: 1 },
  marker: { height: 2, borderRadius: 1 },
  currentMarker: { backgroundColor: c.accentSoft },
  kilometre: { color: c.muted, fontSize: 10, textAlign: 'center' },
  gapNote: { color: c.warning, fontSize: 11 },
});

const lightStyles = StyleSheet.create({
  ...defaultStyles,
  title: { ...defaultStyles.title, fontSize: 18, color: '#221F1C', fontWeight: '700' },
  unit: { ...defaultStyles.unit, color: '#655F59' },
  pace: { ...defaultStyles.pace, color: '#221F1C', fontSize: 15 },
  currentPace: { color: '#C5420B' },
  chart: { ...defaultStyles.chart, gap: 14 },
  track: { ...defaultStyles.track, height: 84 },
  bar: { borderRadius: 10, backgroundColor: '#EDE6DE' },
  complete: { backgroundColor: '#DDD1C4' },
  current: { backgroundColor: '#FF5B0A' },
  marker: { height: 0 },
  currentMarker: { backgroundColor: 'transparent' },
  kilometre: { ...defaultStyles.kilometre, fontSize: 13, color: '#655F59' },
  gap: { borderColor: '#A95B04', borderWidth: 1 },
  gapNote: { ...defaultStyles.gapNote, color: '#864508' },
});
