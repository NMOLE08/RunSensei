import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppText } from '@/design/components';
import type { LiveRunMetrics } from '@/domain/tracking/liveRunMetrics';
import type { TrackerUiOperation } from '@/domain/tracking/controls';
import type { UnitSystem } from '@/domain/training/entities';
import { LiveSplitComparison, LiveWorkoutControls } from '@/features/execution/LiveWorkoutDashboard';
import { dashboardRecordingCopy } from '@/features/execution/liveWorkoutPresentation';
import { TortoRouteMap } from './TortoRouteMap';
import type { TortoCoordinate } from './TortoRouteMap';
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
  const values = [
    { label: 'TIME', value: formatTrackerTime(metrics.activeElapsedMs), unit: 'active' },
    { label: 'AVG PACE', value: formatTrackerPace(timerOnly ? null : metrics.averagePaceSecPerKm, units), unit: paceUnit(units) },
    { label: 'DISTANCE', value: formatTrackerDistance(metrics.distanceMeters, units), unit: distanceUnit(units) },
  ];
  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.safe}>
    <StatusBar style="light" />
    <View style={styles.mapArea}>
      <TortoRouteMap segments={segments} showUserLocation={!timerOnly} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={styles.mapHeader}><View style={styles.brand}><View style={styles.dot} /><AppText style={styles.brandText}>TORTO</AppText></View><View style={styles.status}><View style={styles.dot} /><AppText style={styles.statusText}>{status.toUpperCase()}</AppText></View></View>
      <View pointerEvents="none" style={styles.gps}><View style={[styles.gpsDot, metrics.gpsQuality.state === 'reliable' && styles.gpsGood]} /><View><AppText style={styles.gpsTitle}>{quality}</AppText><AppText style={styles.gpsDetail}>{age === null ? 'No recorded fix yet' : age < 5 ? 'Last fix just now' : `Last fix ${age}s ago`}</AppText></View></View>
    </View>
    <View style={styles.sheet}>
      <Pressable onPress={() => setExpanded(!expanded)} accessibilityRole="button" accessibilityLabel={expanded ? 'Collapse workout metrics' : 'Expand workout metrics'} accessibilityState={{ expanded }} style={styles.sheetHandle}><View style={styles.handle} /><AppText style={styles.sheetHint}>{expanded ? 'LESS DETAIL  ⌄' : 'WORKOUT DETAILS  ⌃'}</AppText></Pressable>
      <ScrollView style={expanded ? styles.expanded : undefined} contentContainerStyle={styles.sheetContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.metrics, expanded && styles.metricsExpanded]}>{values.map(item => <View key={item.label} style={[styles.metric, expanded && styles.metricExpanded]}><AppText style={styles.metricLabel}>{item.label}</AppText><AppText adjustsFontSizeToFit numberOfLines={1} style={[styles.metricValue, expanded && styles.metricValueExpanded]}>{item.value}</AppText><AppText style={styles.metricUnit}>{item.unit}</AppText></View>)}</View>
        {expanded && <View style={styles.detail}><AppText style={styles.detailTitle}>Your activity</AppText><AppText style={styles.detailText}>Active time excludes pauses. Pace is an average of your recorded distance.</AppText><AppText style={styles.detailText}>{quality}{age !== null ? ` · last accepted fix ${age}s ago` : ''}</AppText></View>}
        {expanded && <LiveSplitComparison metrics={metrics} timerOnly={timerOnly} operation={operation} units={units} />}
        {(metrics.recordingState === 'interrupted' || metrics.recordingState === 'error') && <AppText accessibilityRole="alert" style={styles.notice}>Recording needs review. Finish to save your recorded progress.</AppText>}
        {message && <AppText accessibilityLiveRegion="polite" style={styles.notice}>{message}</AppText>}
        {error && <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText>}
      </ScrollView>
      <View style={styles.actions}><LiveWorkoutControls metrics={metrics} operation={operation} onPause={onPause} onResume={onResume} onFinish={onFinish} />
        {metrics.recordingState !== 'recording' && <Pressable disabled={operation !== null} onPress={onDiscard} accessibilityRole="button" accessibilityLabel="Discard recording" style={styles.discard}><AppText style={styles.discardText}>Discard recording</AppText></Pressable>}
      </View>
    </View>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background }, mapArea: { flex: 1, minHeight: 160, backgroundColor: c.surface },
  mapHeader: { position: 'absolute', top: 16, left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, brand: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: c.background, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 9 }, brandText: { color: c.text, fontSize: 11, fontWeight: '800', letterSpacing: 2 }, dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.accent }, status: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: c.background, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 20 }, statusText: { color: c.text, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  gps: { position: 'absolute', top: 56, left: 20, flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 16, backgroundColor: c.background, paddingHorizontal: 13, paddingVertical: 9, maxWidth: '85%' }, gpsDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: c.warning }, gpsGood: { backgroundColor: '#9ecb82' }, gpsTitle: { color: c.text, fontWeight: '700', fontSize: 12 }, gpsDetail: { color: c.muted, fontSize: 10, marginTop: 2 },
  sheet: { maxHeight: '75%', backgroundColor: c.background, borderTopLeftRadius: 26, borderTopRightRadius: 26, marginTop: -12, paddingHorizontal: 20, paddingBottom: 8 }, sheetHandle: { alignItems: 'center', paddingTop: 10, paddingBottom: 8, gap: 6 }, handle: { width: 34, height: 4, borderRadius: 2, backgroundColor: c.border }, sheetHint: { color: c.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.1 }, sheetContent: { gap: 12 }, expanded: { height: 220, flexGrow: 0, flexShrink: 1 }, metrics: { flexDirection: 'row', paddingVertical: 12 }, metricsExpanded: { flexDirection: 'column', gap: 12 }, metric: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 }, metricExpanded: { flex: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12 }, metricValueExpanded: { fontSize: 38 }, metricLabel: { color: c.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1 }, metricValue: { color: c.text, fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -1 }, metricUnit: { color: c.muted, fontSize: 11 }, detail: { backgroundColor: c.surface, borderRadius: 16, padding: 14, gap: 6 }, detailTitle: { color: c.text, fontWeight: '800', fontSize: 15 }, detailText: { color: c.muted, fontSize: 12, lineHeight: 18 }, notice: { color: c.muted, fontSize: 12, lineHeight: 18 }, error: { color: c.danger, fontSize: 13, lineHeight: 19 }, actions: { paddingTop: 12 }, discard: { minHeight: 38, alignItems: 'center', justifyContent: 'center' }, discardText: { color: c.muted, fontSize: 13, fontWeight: '700' },
});
