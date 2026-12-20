import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { LiveRunMetrics } from '@/domain/tracking/liveRunMetrics';
import type { UnitSystem } from '@/domain/training/entities';
import type { TrackerUiOperation } from '@/domain/tracking/controls';
import { trackerControlState } from '@/domain/tracking/controls';
import { AppText } from '@/design/components';
import { trackerColors as c } from '@/features/tracker/trackerTheme';
import { distanceUnit, formatTrackerDistance, formatTrackerPace, formatTrackerTime, paceUnit } from '@/features/tracker/trackerFormatting';
import { WorkoutSplitStrip } from '@/features/tracker/WorkoutSplitStrip';
import { dashboardRecordingCopy, unavailablePaceCopy } from './liveWorkoutPresentation';

export type GuidedDashboardPhase = { title: string; detail: string; target: string; purpose: string | null; remaining: string | null; next: string | null; repetition: string | null };
export type LiveWorkoutDashboardProps = {
  metrics: LiveRunMetrics;
  timerOnly: boolean;
  operation: TrackerUiOperation | 'completing' | null;
  onPause?: () => void;
  onResume?: () => void;
  onFinish?: () => void;
  phase?: GuidedDashboardPhase | null;
  showControls?: boolean;
  units?: UnitSystem;
};

export const LiveWorkoutDashboard = memo(function LiveWorkoutDashboard({ metrics, timerOnly, operation, onPause, onResume, onFinish, phase, showControls = true, units = 'metric' }: LiveWorkoutDashboardProps) {
  const { status, quality } = dashboardRecordingCopy(metrics, operation, timerOnly);
  const needsReview = metrics.recordingState === 'interrupted' || metrics.recordingState === 'error';
  const averagePace = timerOnly ? null : metrics.averagePaceSecPerKm;
  const heroValue = formatTrackerPace(averagePace, units);
  const elapsed = formatTrackerTime(metrics.activeElapsedMs);
  const distance = formatTrackerDistance(metrics.distanceMeters, units);

  return <View style={styles.dashboard} accessibilityLabel={`Live workout dashboard. ${status}.`}>
    <View style={styles.statusRow}>
      <View style={[styles.statusPill, needsReview && styles.warningPill]}>
        <View style={[styles.statusDot, metrics.recordingState === 'recording' && operation === null && styles.statusDotLive]} />
        <AppText style={styles.status}>{status.toUpperCase()}</AppText>
      </View>
      <View accessibilityLabel={`Active time: ${elapsed}. Excludes pauses.`} style={styles.elapsed}>
        <AppText style={styles.elapsedLabel}>ACTIVE TIME</AppText>
        <AppText adjustsFontSizeToFit numberOfLines={1} style={styles.elapsedValue}>{elapsed}</AppText>
      </View>
    </View>
    <AppText accessibilityLiveRegion="polite" style={styles.quality}>{quality}</AppText>

    {needsReview && <View accessibilityRole="alert" style={styles.recovery}>
      <AppText style={styles.recoveryTitle}>Review your recorded progress.</AppText>
      <AppText style={styles.recoveryCopy}>Recording did not resume automatically. Use Finish to save the recorded portion.</AppText>
      {onFinish && metrics.recordingState === 'interrupted' && <Pressable accessibilityRole="button" disabled={operation !== null} accessibilityState={{ disabled: operation !== null }} onPress={onFinish} style={({ pressed }) => [styles.recoveryAction, pressed && styles.pressed, operation !== null && styles.disabled]}><AppText style={styles.recoveryActionText}>{operation === 'finishing' ? 'Saving…' : 'Finish recorded portion'}</AppText></Pressable>}
    </View>}

    <View style={styles.hero}>
      <AppText style={styles.heroLabel}>AVERAGE PACE</AppText>
      <AppText accessibilityLabel={`Average pace ${heroValue} ${paceUnit(units)}`} adjustsFontSizeToFit numberOfLines={1} style={styles.heroValue}>{heroValue}</AppText>
      <AppText style={styles.heroUnit}>{paceUnit(units)}</AppText>
      {heroValue === '—' && timerOnly && <AppText style={styles.heroDetail}>{unavailablePaceCopy(metrics, timerOnly)}</AppText>}
    </View>

    <View accessibilityLabel={`Distance: ${distance} ${distanceUnit(units)}${metrics.distanceMeters === null ? '. GPS unavailable' : ''}`} style={styles.distance}>
      <AppText style={styles.heroLabel}>DISTANCE</AppText>
      <AppText adjustsFontSizeToFit numberOfLines={1} style={styles.distanceValue}>{distance}</AppText>
      <AppText style={styles.heroUnit}>{distanceUnit(units)}</AppText>
    </View>

    {phase && <View style={styles.phase}><AppText style={styles.sectionLabel}>CURRENT STEP{phase.repetition ? ` · ${phase.repetition}` : ''}</AppText><View style={styles.phaseTitleRow}><AppText style={styles.phaseTitle}>{phase.title}</AppText>{phase.remaining && <AppText style={styles.phaseRemaining}>{phase.remaining}</AppText>}</View><AppText style={styles.phaseTarget}>{phase.target}</AppText><AppText style={styles.phaseDetail}>{phase.detail}</AppText>{phase.purpose && <AppText style={styles.phaseDetail}>{phase.purpose}</AppText>}{phase.next && <AppText style={styles.phaseNext}>Next · {phase.next}</AppText>}</View>}

    <WorkoutSplitStrip metrics={metrics} timerOnly={timerOnly} updating={operation !== null} units={units} />
    {showControls && <LiveWorkoutControls metrics={metrics} operation={operation} onPause={onPause} onResume={onResume} onFinish={onFinish} />}
  </View>;
});

export function LiveWorkoutControls({ metrics, operation, onPause, onResume, onFinish }: Pick<LiveWorkoutDashboardProps, 'metrics' | 'operation' | 'onPause' | 'onResume' | 'onFinish'>) {
  const controls = trackerControlState(metrics.recordingState, operation === 'completing' ? null : operation);
  const busy = operation !== null;
  return <View style={styles.controls}>
    {controls.pauseVisible && <DashboardButton label={operation === 'pausing' ? 'Pausing…' : 'Pause'} tone="pause" disabled={busy} onPress={onPause} />}
    {controls.resumeVisible && <DashboardButton label={controls.resumeLabel} tone="resume" disabled={busy} onPress={onResume} />}
    {controls.finishVisible && !controls.pauseVisible && <DashboardButton label={operation === 'finishing' ? 'Saving…' : 'Finish'} tone="finish" disabled={busy} onPress={onFinish} />}
  </View>;
}

function DashboardButton({ label, tone, disabled, onPress }: { label: string; tone: 'pause' | 'resume' | 'finish'; disabled: boolean; onPress?: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || !onPress }} disabled={disabled || !onPress} onPress={onPress} style={({ pressed }) => [styles.control, tone !== 'finish' && styles.primaryControl, pressed && styles.pressed, (disabled || !onPress) && styles.disabled]}><AppText style={[styles.controlText, tone === 'finish' && styles.finishText]}>{label}</AppText></Pressable>;
}

const styles = StyleSheet.create({
  dashboard: { width: '100%', gap: 18 },
  statusRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, paddingTop: 4 },
  statusPill: { alignItems: 'center', flexDirection: 'row', gap: 7, paddingVertical: 6, maxWidth: '100%', flexShrink: 1 },
  warningPill: { borderBottomColor: c.warning, borderBottomWidth: 1 }, statusDot: { backgroundColor: c.muted, borderRadius: 4, height: 7, width: 7 }, statusDotLive: { backgroundColor: c.accent }, status: { color: c.text, fontSize: 11, lineHeight: 16, fontWeight: '700', letterSpacing: 1.2, flexShrink: 1 },
  elapsed: { alignItems: 'flex-end', flexShrink: 1 }, elapsedLabel: { color: c.muted, fontSize: 9, lineHeight: 14, fontWeight: '700', letterSpacing: 1 }, elapsedValue: { color: c.text, fontSize: 25, lineHeight: 32, fontWeight: '700', fontVariant: ['tabular-nums'] },
  quality: { color: c.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: -8 },
  hero: { alignItems: 'center', paddingTop: 8, paddingBottom: 4 }, heroValue: { color: c.text, fontSize: 96, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -5, lineHeight: 108, width: '100%', textAlign: 'center' }, heroLabel: { color: c.muted, fontSize: 11, lineHeight: 16, fontWeight: '700', letterSpacing: 1.8, textAlign: 'center' }, heroUnit: { color: c.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' }, heroDetail: { color: c.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 6 },
  distance: { alignItems: 'center', paddingTop: 20, paddingBottom: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }, distanceValue: { color: c.text, fontSize: 68, lineHeight: 78, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -2, width: '100%', textAlign: 'center' },
  sectionLabel: { color: c.muted, fontSize: 10, lineHeight: 14, letterSpacing: 1.2, fontWeight: '800' },
  phase: { backgroundColor: c.surfaceRaised, borderRadius: 24, gap: 7, padding: 20 }, phaseTitleRow: { alignItems: 'baseline', flexDirection: 'row', gap: 12, justifyContent: 'space-between' }, phaseTitle: { color: c.text, flex: 1, fontSize: 22, fontWeight: '800' }, phaseRemaining: { color: c.accentSoft, fontSize: 19, fontVariant: ['tabular-nums'], fontWeight: '800' }, phaseTarget: { color: c.text, fontSize: 16, fontWeight: '700' }, phaseDetail: { color: c.muted, fontSize: 13, lineHeight: 20 }, phaseNext: { color: c.accentSoft, fontSize: 13, lineHeight: 20 },
  recovery: { backgroundColor: c.surfaceRaised, borderLeftColor: c.warning, borderLeftWidth: 3, borderRadius: 18, gap: 8, padding: 18 }, recoveryTitle: { color: c.text, fontSize: 16, fontWeight: '800' }, recoveryCopy: { color: c.muted, fontSize: 13, lineHeight: 20 }, recoveryAction: { minHeight: 48, justifyContent: 'center', paddingVertical: 8 }, recoveryActionText: { color: c.danger, fontSize: 14, fontWeight: '800' },
  controls: { flexDirection: 'row', gap: 12 }, control: { alignItems: 'center', borderRadius: 999, flex: 1, justifyContent: 'center', minHeight: 60, paddingHorizontal: 16, paddingVertical: 14, borderColor: c.border, borderWidth: 1, backgroundColor: c.surface }, primaryControl: { backgroundColor: c.accent, borderColor: c.accent }, controlText: { color: c.background, fontSize: 17, fontWeight: '800' }, finishText: { color: c.text }, pressed: { opacity: .78 }, disabled: { opacity: .46 },
});
