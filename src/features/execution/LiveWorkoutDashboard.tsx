import { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import type { LiveRunMetrics } from '@/domain/tracking/liveRunMetrics';
import type { UnitSystem } from '@/domain/training/entities';
import type { TrackerUiOperation } from '@/domain/tracking/controls';
import { trackerControlState } from '@/domain/tracking/controls';
import { AppText } from '@/design/components';
import { colors } from '@/design/tokens';
import { trackerColors as c } from '@/features/tracker/trackerTheme';
import { distanceUnit, formatTrackerDistance, formatTrackerPace, formatTrackerTime, paceUnit } from '@/features/tracker/trackerFormatting';
import { currentPaceAvailable, currentSplitPaceSecondsPerKm, dashboardRecordingCopy, recentCompletedSplits, unavailablePaceCopy } from './liveWorkoutPresentation';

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

function Metric({ label, value, detail, accent = false }: { label: string; value: string; detail?: string; accent?: boolean }) {
  const { fontScale } = useWindowDimensions();
  return <View accessibilityLabel={`${label}: ${value}${detail ? `. ${detail}` : ''}`} style={[styles.metric, { minWidth: Math.min(180, 90 * fontScale) }, accent && styles.metricAccent]}>
    <AppText style={styles.metricLabel}>{label}</AppText>
    <AppText adjustsFontSizeToFit numberOfLines={1} style={[styles.metricValue, accent && styles.accentText]}>{value}</AppText>
    {detail && <AppText style={styles.metricDetail}>{detail}</AppText>}
  </View>;
}

export const LiveWorkoutDashboard = memo(function LiveWorkoutDashboard({ metrics, timerOnly, operation, onPause, onResume, onFinish, phase, showControls = true, units = 'metric' }: LiveWorkoutDashboardProps) {
  const showRecentPace = currentPaceAvailable(metrics) && operation === null && !timerOnly;
  const { status, quality } = dashboardRecordingCopy(metrics, operation, timerOnly);
  const needsReview = metrics.recordingState === 'interrupted' || metrics.recordingState === 'error';
  const heroValue = showRecentPace ? formatTrackerPace(metrics.rollingPaceSecPerKm, units) : formatTrackerTime(metrics.activeElapsedMs);

  return <View style={styles.dashboard} accessibilityLabel={`Live workout dashboard. ${status}.`}>
    <View style={styles.statusRow}>
      <View style={[styles.statusPill, needsReview && styles.warningPill]}>
        <View style={[styles.statusDot, metrics.recordingState === 'recording' && operation === null && styles.statusDotLive]} />
        <AppText style={styles.status}>{status.toUpperCase()}</AppText>
      </View>
      <AppText accessibilityLiveRegion="polite" style={styles.quality}>{quality}</AppText>
    </View>

    {needsReview && <View accessibilityRole="alert" style={styles.recovery}>
      <AppText style={styles.recoveryTitle}>Review your recorded progress.</AppText>
      <AppText style={styles.recoveryCopy}>Recording did not resume automatically. Use Finish to save the recorded portion.</AppText>
      {onFinish && metrics.recordingState === 'interrupted' && <Pressable accessibilityRole="button" disabled={operation !== null} accessibilityState={{ disabled: operation !== null }} onPress={onFinish} style={({ pressed }) => [styles.recoveryAction, pressed && styles.pressed, operation !== null && styles.disabled]}><AppText style={styles.recoveryActionText}>{operation === 'finishing' ? 'Saving…' : 'Finish recorded portion'}</AppText></Pressable>}
    </View>}

    <View style={styles.hero}>
      <AppText accessibilityLabel={`${showRecentPace ? 'Recent pace' : 'Active time'} ${heroValue}${showRecentPace ? ` ${paceUnit(units)}` : ''}`} adjustsFontSizeToFit numberOfLines={1} style={[styles.heroValue, !showRecentPace && styles.heroTime]}>{heroValue}</AppText>
      <AppText style={styles.heroLabel}>{showRecentPace ? `RECENT PACE · ${paceUnit(units).toUpperCase()}` : 'ACTIVE TIME'}</AppText>
      {!showRecentPace && <AppText style={styles.heroDetail}>{operation !== null ? quality : unavailablePaceCopy(metrics, timerOnly)}</AppText>}
    </View>

    <View style={styles.metricGrid}>
      <Metric label="DISTANCE" value={formatTrackerDistance(metrics.distanceMeters, units)} detail={metrics.distanceMeters === null ? 'GPS unavailable' : distanceUnit(units)} accent />
      <Metric label="ACTIVE TIME" value={formatTrackerTime(metrics.activeElapsedMs)} detail="Excludes pauses" />
      <Metric label="AVERAGE PACE" value={formatTrackerPace(metrics.averagePaceSecPerKm, units)} detail={paceUnit(units)} />
    </View>

    {phase && <View style={styles.phase}><AppText style={styles.sectionLabel}>CURRENT STEP{phase.repetition ? ` · ${phase.repetition}` : ''}</AppText><View style={styles.phaseTitleRow}><AppText style={styles.phaseTitle}>{phase.title}</AppText>{phase.remaining && <AppText style={styles.phaseRemaining}>{phase.remaining}</AppText>}</View><AppText style={styles.phaseTarget}>{phase.target}</AppText><AppText style={styles.phaseDetail}>{phase.detail}</AppText>{phase.purpose && <AppText style={styles.phaseDetail}>{phase.purpose}</AppText>}{phase.next && <AppText style={styles.phaseNext}>Next · {phase.next}</AppText>}</View>}

    <LiveSplitComparison metrics={metrics} timerOnly={timerOnly} operation={operation} units={units} />
    {showControls && <LiveWorkoutControls metrics={metrics} operation={operation} onPause={onPause} onResume={onResume} onFinish={onFinish} />}
  </View>;
});

/** Completed height compares speed; the outlined live column fills only as distance is recorded. */
const LiveSplitComparison = memo(function LiveSplitComparison({ metrics, timerOnly, operation, units }: Pick<LiveWorkoutDashboardProps, 'metrics' | 'timerOnly' | 'operation'> & { units: UnitSystem }) {
  const { fontScale } = useWindowDimensions();
  const columnSize = { width: 44 * Math.min(fontScale, 2) };
  const recent = recentCompletedSplits(metrics.completedKmSplits);
  const candidate = metrics.currentPartialKm;
  const partial = !timerOnly && candidate && Number.isFinite(candidate.distanceMeters) && candidate.distanceMeters >= 0 ? candidate : null;
  const completed = recent?.slice(partial ? -4 : -5) ?? [];
  const partialPace = operation === null ? currentSplitPaceSecondsPerKm(metrics) : null;
  const progress = partial ? Math.max(0, Math.min(1, partial.distanceMeters / 1000)) : 0;
  const paces = completed.map(split => split.paceSecPerKm);
  if (partial && partialPace !== null) paces.push(partialPace);
  const fastest = paces.length > 0 ? Math.min(...paces) : null;
  const comparisonHeight = (pace: number) => fastest === null ? 100 : Math.min(100, Math.max(0, fastest / pace * 100));
  const partialHeight = partialPace === null ? 100 : comparisonHeight(partialPace);
  const liveLabel = metrics.recordingState === 'paused' ? 'PAUSED'
    : metrics.recordingState === 'interrupted' || metrics.recordingState === 'error' ? 'REVIEW'
    : metrics.recordingState === 'finishing' || operation === 'finishing' ? 'SAVING'
    : metrics.recordingState === 'saved' ? 'PARTIAL'
    : metrics.recordingState === 'cancelled' ? 'STOPPED'
    : metrics.gpsQuality.state === 'stale' || metrics.refreshHealth?.status === 'stale' || metrics.refreshHealth?.status === 'failed' ? 'STALE'
    : operation !== null || metrics.refreshHealth?.status === 'recovering' || metrics.refreshHealth?.status === 'pending' ? 'UPDATING'
    : metrics.gpsQuality.state === 'acquiring' || metrics.gpsQuality.state === 'unavailable' ? 'GPS WAIT'
    : partial?.gpsCoverage === 'gaps' ? 'GPS GAP' : 'LIVE';

  return <View style={styles.splitPanel}>
    <View style={styles.sectionHeading}><AppText style={styles.splitTitle}>Split comparison</AppText><AppText style={styles.smallCopy}>1 km · {paceUnit(units)}</AppText></View>
    {timerOnly ? <AppText style={styles.emptyCopy}>Splits are unavailable for a timer-only workout.</AppText>
      : recent === null ? <AppText style={styles.emptyCopy}>Splits are unavailable for this older recording.</AppText>
      : completed.length === 0 && !partial ? <AppText style={styles.emptyCopy}>Your kilometre splits will build here as you record.</AppText>
      : <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.splitChart}>
          {completed.map(split => <View key={split.id} accessibilityLabel={`Completed kilometre ${split.kilometre}, average pace ${formatTrackerPace(split.paceSecPerKm, units)} ${paceUnit(units)}${split.gpsCoverage === 'gaps' ? ', includes GPS gap' : ''}`} style={[styles.barColumn, columnSize]}>
            <AppText style={styles.barPace}>{formatTrackerPace(split.paceSecPerKm, units)}</AppText>
            <View style={styles.barTrack}><View style={[styles.completedBar, { height: `${comparisonHeight(split.paceSecPerKm)}%`, backgroundColor: split.gpsCoverage === 'gaps' ? colors.butter : colors.moss }]} /></View>
            <AppText style={styles.barLabel}>{split.kilometre}</AppText>{split.gpsCoverage === 'gaps' && <AppText style={styles.barStatus}>GPS GAP</AppText>}
          </View>)}
          {partial && <View accessibilityLabel={`Ongoing kilometre ${partial.kilometre}, ${liveLabel.toLowerCase()}, ${formatTrackerDistance(partial.distanceMeters, 'metric')} of 1 kilometre recorded, ${Math.round(progress * 100)} percent complete. Average split pace ${partialPace === null ? 'unavailable' : `${formatTrackerPace(partialPace, units)} ${paceUnit(units)}`}. Fill shows distance progress${partialPace === null ? '' : '; outline height compares current average split pace'}.`} style={[styles.barColumn, columnSize]}>
            <AppText style={[styles.barPace, styles.liveText]}>{formatTrackerPace(partialPace, units)}</AppText>
            <View style={styles.liveBarTrack}><View style={[styles.liveOutline, { height: `${partialHeight}%` }]}><View style={[styles.liveFill, { height: `${progress * 100}%` }]} /></View></View>
            <AppText style={styles.barLabel}>{partial.kilometre}</AppText><AppText style={[styles.barStatus, styles.liveText]}>{liveLabel}</AppText>
          </View>}
        </ScrollView>

      </>}
  </View>;
});

export function LiveWorkoutControls({ metrics, operation, onPause, onResume, onFinish }: Pick<LiveWorkoutDashboardProps, 'metrics' | 'operation' | 'onPause' | 'onResume' | 'onFinish'>) {
  const controls = trackerControlState(metrics.recordingState, operation === 'completing' ? null : operation);
  const busy = operation !== null;
  return <View style={styles.controls}>
    {controls.pauseVisible && <DashboardButton label={operation === 'pausing' ? 'Pausing…' : 'Pause'} tone="pause" disabled={busy} onPress={onPause} />}
    {controls.resumeVisible && <DashboardButton label={controls.resumeLabel} tone="resume" disabled={busy} onPress={onResume} />}
    {controls.finishVisible && <DashboardButton label={operation === 'finishing' ? 'Saving…' : 'Finish'} tone="finish" disabled={busy} onPress={onFinish} />}
  </View>;
}

function DashboardButton({ label, tone, disabled, onPress }: { label: string; tone: 'pause' | 'resume' | 'finish'; disabled: boolean; onPress?: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || !onPress }} disabled={disabled || !onPress} onPress={onPress} style={({ pressed }) => [styles.control, tone !== 'finish' && styles.primaryControl, pressed && styles.pressed, (disabled || !onPress) && styles.disabled]}><AppText style={[styles.controlText, tone === 'finish' && styles.finishText]}>{label}</AppText></Pressable>;
}

const styles = StyleSheet.create({
  dashboard: { width: '100%', gap: 18 },
  statusRow: { alignItems: 'center', gap: 6, paddingTop: 4 },
  statusPill: { alignItems: 'center', flexDirection: 'row', gap: 8, backgroundColor: c.surface, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9, maxWidth: '100%' },
  warningPill: { borderColor: c.warning, borderWidth: 1 }, statusDot: { backgroundColor: c.muted, borderRadius: 4, height: 7, width: 7 }, statusDotLive: { backgroundColor: c.accent }, status: { color: c.text, fontSize: 10, lineHeight: 15, fontWeight: '800', letterSpacing: 1.8, flexShrink: 1 }, quality: { color: c.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  hero: { alignItems: 'center', paddingTop: 0, paddingBottom: 4 }, heroValue: { color: c.text, fontSize: 86, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -5, lineHeight: 96, width: '100%', textAlign: 'center' }, heroTime: { fontSize: 78, letterSpacing: -3 }, heroLabel: { color: c.accent, fontSize: 11, lineHeight: 16, fontWeight: '800', letterSpacing: 1.8, textAlign: 'center' }, heroDetail: { color: c.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 6 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, metric: { flexGrow: 1, flexBasis: '28%', padding: 12, borderRadius: 22, backgroundColor: c.surface, gap: 6 }, metricAccent: { borderLeftColor: c.accent, borderLeftWidth: 3 }, metricLabel: { color: c.muted, fontSize: 9, lineHeight: 13, letterSpacing: .5, fontWeight: '700' }, metricValue: { color: c.text, fontSize: 25, lineHeight: 32, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -.7 }, accentText: { color: c.text }, metricDetail: { color: c.muted, fontSize: 10, lineHeight: 15 },
  sectionLabel: { color: c.muted, fontSize: 10, lineHeight: 14, letterSpacing: 1.2, fontWeight: '800' }, sectionHeading: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }, smallCopy: { color: c.muted, fontSize: 11, lineHeight: 17 },
  splitPanel: { backgroundColor: c.surface, borderRadius: 28, padding: 18, gap: 12 }, splitTitle: { color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '700' },
  splitChart: { alignItems: 'flex-start', justifyContent: 'center', flexGrow: 1, gap: 6, paddingVertical: 2 }, barColumn: { alignItems: 'center', gap: 5 }, barPace: { color: c.text, fontSize: 11, lineHeight: 16, fontWeight: '700', fontVariant: ['tabular-nums'] }, barTrack: { height: 94, width: 32, borderRadius: 16, backgroundColor: c.surfaceRaised, justifyContent: 'flex-end', overflow: 'hidden' }, completedBar: { width: '100%', borderRadius: 16 }, barLabel: { color: c.muted, fontSize: 11, lineHeight: 15 }, barStatus: { color: c.muted, fontSize: 8, lineHeight: 12, letterSpacing: .6, fontWeight: '800' },
  liveBarTrack: { height: 94, width: 32, justifyContent: 'flex-end' }, liveOutline: { width: '100%', borderRadius: 16, borderWidth: 1, borderColor: c.accent, borderStyle: 'dashed', justifyContent: 'flex-end', overflow: 'hidden', backgroundColor: c.surfaceRaised }, liveFill: { width: '100%', backgroundColor: c.accent, borderRadius: 16 }, liveText: { color: c.accent }, emptyCopy: { color: c.muted, fontSize: 13, lineHeight: 20, paddingVertical: 8 },
  phase: { backgroundColor: c.surfaceRaised, borderRadius: 24, gap: 7, padding: 20 }, phaseTitleRow: { alignItems: 'baseline', flexDirection: 'row', gap: 12, justifyContent: 'space-between' }, phaseTitle: { color: c.text, flex: 1, fontSize: 22, fontWeight: '800' }, phaseRemaining: { color: c.accentSoft, fontSize: 19, fontVariant: ['tabular-nums'], fontWeight: '800' }, phaseTarget: { color: c.text, fontSize: 16, fontWeight: '700' }, phaseDetail: { color: c.muted, fontSize: 13, lineHeight: 20 }, phaseNext: { color: c.accentSoft, fontSize: 13, lineHeight: 20 },
  recovery: { backgroundColor: c.surfaceRaised, borderLeftColor: c.warning, borderLeftWidth: 3, borderRadius: 18, gap: 8, padding: 18 }, recoveryTitle: { color: c.text, fontSize: 16, fontWeight: '800' }, recoveryCopy: { color: c.muted, fontSize: 13, lineHeight: 20 }, recoveryAction: { minHeight: 48, justifyContent: 'center', paddingVertical: 8 }, recoveryActionText: { color: c.danger, fontSize: 14, fontWeight: '800' },
  controls: { flexDirection: 'row', gap: 12 }, control: { alignItems: 'center', borderRadius: 999, flex: 1, justifyContent: 'center', minHeight: 60, paddingHorizontal: 16, paddingVertical: 14, borderColor: c.border, borderWidth: 1, backgroundColor: c.surface }, primaryControl: { backgroundColor: c.accent, borderColor: c.accent }, controlText: { color: c.background, fontSize: 17, fontWeight: '800' }, finishText: { color: c.text }, pressed: { opacity: .78 }, disabled: { opacity: .46 },
});
