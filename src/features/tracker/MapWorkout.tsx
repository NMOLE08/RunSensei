import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppText } from '@/design/components';
import type { LiveRunMetrics } from '@/domain/tracking/liveRunMetrics';
import type { TrackerUiOperation } from '@/domain/tracking/controls';
import type { UnitSystem } from '@/domain/training/entities';
import { LiveSplitComparison, LiveWorkoutControls } from '@/features/execution/LiveWorkoutDashboard';
import { currentSplitPaceSecondsPerKm, dashboardRecordingCopy, formatActiveTime } from '@/features/execution/liveWorkoutPresentation';
import { TortoRouteMap, type TortoCoordinate } from './TortoRouteMap';
import { distanceUnit, formatTrackerDistance, formatTrackerPace, formatTrackerTime, paceUnit } from './trackerFormatting';
import { trackerColors as c } from './trackerTheme';

export function MapWorkout({ metrics, units, timerOnly, operation, segments, message, error, onPause, onResume, onFinish, onDiscard }: {
  metrics: LiveRunMetrics; units: UnitSystem; timerOnly: boolean; operation: TrackerUiOperation;
  segments: readonly (readonly TortoCoordinate[])[]; message: string | null; error: string | null;
  onPause: () => void; onResume: () => void; onFinish: () => void; onDiscard: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { status, quality } = dashboardRecordingCopy(metrics, operation, timerOnly);
  const lastFix = metrics.gpsQuality.lastAcceptedTimestampMs;
  const age = lastFix === null ? null : Math.max(0, Math.floor((metrics.observedAtMs - lastFix) / 1000));
  const averagePace = timerOnly ? null : metrics.averagePaceSecPerKm;
  const showSplitPace = !timerOnly && metrics.recordingState === 'recording' && metrics.currentPartialKm !== null;
  const splitPace = operation === null ? currentSplitPaceSecondsPerKm(metrics) : null;
  const partial = timerOnly ? null : metrics.currentPartialKm;
  const distance = formatTrackerDistance(metrics.distanceMeters, units);
  const notices = <>
    {(metrics.recordingState === 'interrupted' || metrics.recordingState === 'error') && <AppText accessibilityRole="alert" style={styles.notice}>Recording needs review. Finish to save your recorded progress.</AppText>}
    {message && <AppText accessibilityLiveRegion="polite" style={styles.notice}>{message}</AppText>}
    {error && <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText>}
  </>;

  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.safe}>
    <StatusBar style="light" />
    {expanded ? <>
      <View style={styles.metricsHeader}>
        <Pressable onPress={() => setExpanded(false)} accessibilityRole="button" accessibilityLabel="Collapse workout metrics and show map" accessibilityState={{ expanded: true }} style={styles.toggle}>
          <AppText style={styles.toggleText}>↙  Map</AppText>
        </Pressable>
        <AppText style={styles.statusText}>{status.toUpperCase()}</AppText>
      </View>
      <ScrollView style={styles.metricsScroll} contentContainerStyle={styles.metricsContent}>
        <View style={styles.hero}>
          <WorkoutMetric label="Active time" value={formatActiveTime(metrics.activeElapsedMs)} large />
          <WorkoutMetric label={`${showSplitPace ? 'Current split pace' : 'Average pace'} · ${paceUnit(units)}`}
            value={formatTrackerPace(showSplitPace ? splitPace : averagePace, units)} large emphasized />
          <WorkoutMetric label={`Distance · ${distanceUnit(units)}`} value={distance} large />
        </View>
        <AppText style={styles.notice}>{quality}</AppText>
        <LiveSplitComparison metrics={metrics} timerOnly={timerOnly} operation={operation} units={units} />
        {partial && <AppText style={styles.notice}>
          Kilometre {partial.kilometre} · {formatTrackerDistance(partial.distanceMeters, 'metric')} / 1.00 km
        </AppText>}
        {!timerOnly && !!metrics.completedKmSplits?.length && <View style={styles.splitList}>
          <View style={styles.splitRow}>
            <AppText style={[styles.splitColumn, styles.metricLabel]}>KM</AppText>
            <AppText style={[styles.splitColumn, styles.metricLabel]}>TIME</AppText>
            <AppText style={[styles.splitColumn, styles.splitPace, styles.metricLabel]}>{paceUnit(units)}</AppText>
          </View>
          {metrics.completedKmSplits.map(split => <View key={split.id} style={styles.splitRow}>
            <View style={styles.splitColumn}>
              <AppText style={styles.splitValue}>{split.kilometre}</AppText>
              {split.gpsCoverage === 'gaps' && <AppText style={styles.gapLabel}>GPS gap</AppText>}
            </View>
            <AppText style={[styles.splitColumn, styles.splitValue]}>{formatTrackerTime(split.durationMs)}</AppText>
            <AppText style={[styles.splitColumn, styles.splitPace, styles.splitValue]}>{formatTrackerPace(split.paceSecPerKm, units)}</AppText>
          </View>)}
        </View>}
        {notices}
      </ScrollView>
    </> : <>
      <View style={styles.mapArea}>
        <TortoRouteMap segments={segments} showUserLocation={!timerOnly} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={styles.gps}>
          <AppText style={styles.statusText}>{status.toUpperCase()}</AppText>
          <AppText style={styles.gpsTitle}>{quality}</AppText>
          {!timerOnly && metrics.recordingState === 'recording' && <AppText style={styles.notice}>
            {age === null ? 'No recorded fix yet' : age < 5 ? 'Last fix just now' : age < 60 ? `Last fix ${age}s ago` : `Last fix ${Math.floor(age / 60)}m ago`}
          </AppText>}
        </View>
      </View>
      <ScrollView style={styles.compactScroll} contentContainerStyle={styles.compactContent}>
        <View style={styles.compactHeader}>
          <AppText style={styles.compactTitle}>Workout</AppText>
          <Pressable onPress={() => setExpanded(true)} accessibilityRole="button" accessibilityLabel="Expand workout metrics" accessibilityState={{ expanded: false }} style={styles.toggle}>
            <AppText style={styles.toggleText}>Stats  ⤢</AppText>
          </Pressable>
        </View>
        <View style={styles.metrics}>
          <WorkoutMetric label="Active time" value={formatTrackerTime(metrics.activeElapsedMs)} />
          <WorkoutMetric label={`Avg pace · ${paceUnit(units)}`} value={formatTrackerPace(averagePace, units)} />
          <WorkoutMetric label={`Distance · ${distanceUnit(units)}`} value={distance} />
        </View>
        {notices}
      </ScrollView>
    </>}
    <View style={styles.actions}>
      <LiveWorkoutControls metrics={metrics} operation={operation} onPause={onPause} onResume={onResume} onFinish={onFinish} />
      {metrics.recordingState !== 'recording' && <Pressable disabled={operation !== null} onPress={onDiscard} accessibilityRole="button" accessibilityLabel="Discard recording" style={styles.discard}>
        <AppText style={styles.discardText}>Discard recording</AppText>
      </Pressable>}
    </View>
  </SafeAreaView>;
}

function WorkoutMetric({ label, value, large, emphasized }: { label: string; value: string; large?: boolean; emphasized?: boolean }) {
  return <View style={[styles.metric, large ? styles.heroMetric : styles.compactMetric]}>
    <AppText adjustsFontSizeToFit numberOfLines={1} style={[styles.metricValue, large && styles.heroValue, emphasized && styles.paceValue]}>{value}</AppText>
    <AppText style={[styles.metricLabel, large && styles.heroLabel]}>{label}</AppText>
  </View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  mapArea: { flex: 1, minHeight: 72, backgroundColor: c.surface },
  gps: { position: 'absolute', top: 14, left: 16, maxWidth: '85%', borderRadius: 16, backgroundColor: c.background, paddingHorizontal: 13, paddingVertical: 9, gap: 3 },
  gpsTitle: { color: c.text, fontWeight: '700', fontSize: 12 },
  statusText: { color: c.accentSoft, fontSize: 10, fontWeight: '800', letterSpacing: 1, flexShrink: 1 },
  compactScroll: { flexGrow: 0, maxHeight: '44%', backgroundColor: c.surface },
  compactContent: { paddingHorizontal: 16, paddingBottom: 14, gap: 10 },
  compactHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  compactTitle: { color: c.text, fontSize: 15, fontWeight: '800' },
  toggle: { minHeight: 48, minWidth: 72, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  toggleText: { color: c.accentSoft, fontSize: 15, fontWeight: '800' },
  metrics: { flexDirection: 'row', gap: 6 },
  metric: { minWidth: 0, alignItems: 'center', gap: 4 },
  compactMetric: { flex: 1 },
  metricLabel: { color: c.muted, fontSize: 11, fontWeight: '700', textAlign: 'center' },
  metricValue: { color: c.text, fontSize: 29, fontWeight: '800', fontVariant: ['tabular-nums'] },
  metricsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  metricsScroll: { flex: 1 },
  metricsContent: { flexGrow: 1, paddingHorizontal: 20, paddingVertical: 16, gap: 16 },
  hero: { flexGrow: 1, justifyContent: 'space-evenly', gap: 18 },
  heroMetric: { paddingVertical: 4 },
  heroValue: { width: '100%', textAlign: 'center', fontSize: 49 },
  paceValue: { color: c.accentSoft, fontSize: 64 },
  heroLabel: { fontSize: 14 },
  splitList: { borderRadius: 14, backgroundColor: c.surface, paddingHorizontal: 14 },
  splitRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  splitColumn: { flex: 1, textAlign: 'left' },
  splitPace: { textAlign: 'right' },
  splitValue: { color: c.text, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  gapLabel: { color: c.warning, fontSize: 11 },
  notice: { color: c.muted, fontSize: 12, lineHeight: 18 },
  error: { color: c.danger, fontSize: 13, lineHeight: 19 },
  actions: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingTop: 10, paddingHorizontal: 16, paddingBottom: 6 },
  discard: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  discardText: { color: c.muted, fontSize: 13, fontWeight: '700' },
});
