import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppText } from '@/design/components';
import type { LiveRunMetrics } from '@/domain/tracking/liveRunMetrics';
import type { TrackerUiOperation } from '@/domain/tracking/controls';
import type { UnitSystem } from '@/domain/training/entities';
import { LiveWorkoutControls } from '@/features/execution/LiveWorkoutDashboard';
import { currentSplitPaceSecondsPerKm, dashboardRecordingCopy, formatActiveTime } from '@/features/execution/liveWorkoutPresentation';
import { TortoRouteMap, type TortoCoordinate } from './TortoRouteMap';
import { distanceUnit, formatTrackerDistance, formatTrackerPace, formatTrackerTime, paceUnit } from './trackerFormatting';
import { trackerColors as c } from './trackerTheme';
import { WorkoutSplitStrip } from './WorkoutSplitStrip';

export function MapWorkout({ metrics, units, timerOnly, operation, segments, message, error, onPause, onResume, onFinish, onDiscard }: {
  metrics: LiveRunMetrics; units: UnitSystem; timerOnly: boolean; operation: TrackerUiOperation;
  segments: readonly (readonly TortoCoordinate[])[]; message: string | null; error: string | null;
  onPause: () => void; onResume: () => void; onFinish: () => void; onDiscard: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  useFocusEffect(useCallback(() => {
    if (!expanded) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setExpanded(false);
      return true;
    });
    return () => subscription.remove();
  }, [expanded]));
  const { status, quality } = dashboardRecordingCopy(metrics, operation, timerOnly);
  const paused = metrics.recordingState === 'paused';
  const lastFix = metrics.gpsQuality.lastAcceptedTimestampMs;
  const age = lastFix === null ? null : Math.max(0, Math.floor((metrics.observedAtMs - lastFix) / 1000));
  const averagePace = timerOnly ? null : metrics.averagePaceSecPerKm;
  const showSplitPace = !timerOnly && metrics.recordingState === 'recording' && metrics.currentPartialKm !== null;
  const splitPace = operation === null ? currentSplitPaceSecondsPerKm(metrics) : null;
  const distance = formatTrackerDistance(metrics.distanceMeters, units);
  const notices = <>
    {(metrics.recordingState === 'interrupted' || metrics.recordingState === 'error') && <AppText accessibilityRole="alert" style={styles.notice}>Recording needs review. Finish to save your recorded progress.</AppText>}
    {message && <AppText accessibilityLiveRegion="polite" style={styles.notice}>{message}</AppText>}
    {error && <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText>}
  </>;

  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.safe}>
    <StatusBar style="light" />
    {expanded ? <>
      <View style={[styles.metricsHeader, paused && styles.pausedHeader]} testID="fullscreen-workout-metrics">
        <View style={styles.expandedTitleRow}>
          <Pressable onPress={() => setExpanded(false)} accessibilityRole="button" accessibilityLabel="Show workout map" accessibilityState={{ expanded: true }} style={styles.toggle}>
            <AppText style={styles.toggleText}>‹ Map</AppText>
          </Pressable>
          <AppText style={[styles.statusText, paused && styles.pausedText]}>{status}</AppText>
          <View style={styles.headerSpacer} />
        </View>
        <WorkoutMetric label="Active time" value={formatActiveTime(metrics.activeElapsedMs)} large />
      </View>
      <ScrollView style={styles.metricsScroll} contentContainerStyle={styles.metricsContent}>
        {!timerOnly && <View style={styles.hero}>
          <WorkoutMetric label={`${showSplitPace ? 'Current split pace' : 'Average pace'} · ${paceUnit(units)}`}
            value={formatTrackerPace(showSplitPace ? splitPace : averagePace, units)} large emphasized />
          <WorkoutMetric label={`Distance · ${distanceUnit(units)}`} value={distance} large emphasized />
        </View>}
        {quality !== 'GPS connected' && <AppText style={styles.quality}>{quality}</AppText>}
        <WorkoutSplitStrip metrics={metrics} timerOnly={timerOnly} updating={operation !== null} units={units} />
        {notices}
      </ScrollView>
    </> : <>
      <View style={styles.mapArea} testID="workout-map-pane">
        <TortoRouteMap segments={segments} showUserLocation={!timerOnly} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={styles.gps}>
          <AppText style={styles.gpsTitle}>{quality}</AppText>
          {!timerOnly && metrics.recordingState === 'recording' && <AppText style={styles.notice}>
            {age === null ? 'No recorded fix yet' : age < 5 ? 'Last fix just now' : age < 60 ? `Last fix ${age}s ago` : `Last fix ${Math.floor(age / 60)}m ago`}
          </AppText>}
        </View>
      </View>
      <ScrollView style={styles.compactScroll} contentContainerStyle={styles.compactContent}>
        <View style={[styles.compactHeader, paused && styles.pausedHeader]}>
          <View style={styles.headerSpacer} />
          <AppText style={[styles.statusText, paused && styles.pausedText]}>{status}</AppText>
          <Pressable onPress={() => setExpanded(true)} accessibilityRole="button" accessibilityLabel="Show full-screen workout stats" accessibilityState={{ expanded: false }} style={styles.toggle}>
            <AppText style={styles.toggleText}>Stats ↗</AppText>
          </Pressable>
        </View>
        <View style={styles.metrics}>
          <WorkoutMetric label="Active time" value={formatTrackerTime(metrics.activeElapsedMs)} />
          <WorkoutMetric label={`Avg pace · ${paceUnit(units)}`} value={formatTrackerPace(averagePace, units)} emphasized />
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
    <AppText adjustsFontSizeToFit numberOfLines={1} style={[styles.metricValue, large && styles.heroValue, emphasized && (large ? styles.paceValue : styles.compactPace)]}>{value}</AppText>
    <AppText style={[styles.metricLabel, large && styles.heroLabel]}>{label}</AppText>
  </View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  mapArea: { flex: 1, minHeight: 72, backgroundColor: c.surface },
  gps: { position: 'absolute', top: 14, left: 16, maxWidth: '85%', borderRadius: 16, backgroundColor: c.background, paddingHorizontal: 13, paddingVertical: 9, gap: 3 },
  gpsTitle: { color: c.text, fontWeight: '700', fontSize: 12 },
  statusText: { color: c.accentSoft, fontSize: 10, fontWeight: '800', letterSpacing: 1, flexShrink: 1 },
  compactScroll: { flexGrow: 0, maxHeight: '44%', marginHorizontal: 14, marginBottom: 10, marginTop: 8, borderRadius: 18, backgroundColor: c.surface, overflow: 'hidden' },
  compactContent: { paddingBottom: 10, gap: 7 },
  compactHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.surfaceRaised },
  expandedTitleRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSpacer: { width: 72 },
  pausedHeader: { backgroundColor: c.surfaceRaised, borderBottomWidth: 2, borderBottomColor: c.warning },
  pausedText: { color: c.warning },
  toggle: { minHeight: 48, minWidth: 72, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  toggleText: { color: c.accentSoft, fontSize: 15, fontWeight: '800' },
  metrics: { paddingHorizontal: 6, flexDirection: 'row', gap: 6 },
  metric: { minWidth: 0, alignItems: 'center', gap: 4 },
  compactMetric: { flex: 1 },
  metricLabel: { color: c.muted, fontSize: 11, fontWeight: '700', textAlign: 'center' },
  metricValue: { color: c.text, fontSize: 29, lineHeight: 36, fontWeight: '800', fontVariant: ['tabular-nums'] },
  compactPace: { color: c.accentSoft, fontSize: 35, lineHeight: 40 },
  metricsHeader: { paddingHorizontal: 12, paddingBottom: 10, backgroundColor: c.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  metricsScroll: { flex: 1 },
  quality: { color: c.muted, fontSize: 12, textAlign: 'center' },
  metricsContent: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 16, gap: 12 },
  hero: { flexGrow: 1, justifyContent: 'space-evenly', gap: 13 },
  heroMetric: { paddingVertical: 4 },
  heroValue: { width: '100%', textAlign: 'center', fontSize: 45, lineHeight: 52 },
  paceValue: { color: c.text, fontSize: 68, lineHeight: 78, letterSpacing: -2 },
  heroLabel: { fontSize: 14 },
  notice: { color: c.muted, fontSize: 12, lineHeight: 18 },
  error: { color: c.danger, fontSize: 13, lineHeight: 19 },
  actions: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingTop: 10, paddingHorizontal: 16, paddingBottom: 6 },
  discard: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  discardText: { color: c.muted, fontSize: 13, fontWeight: '700' },
});
