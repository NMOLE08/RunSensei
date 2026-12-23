import { haptic } from '@/services/haptics';
import { Reveal } from '@/design/Motion';
import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { BackHandler, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '@/design/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { WorkoutFace } from './WorkoutFace';
import { WorkoutHeader, WorkoutActions } from './WorkoutChrome';
import type { LiveRunMetrics } from '@/domain/tracking/liveRunMetrics';
import { trackerControlState, type TrackerUiOperation } from '@/domain/tracking/controls';
import type { UnitSystem } from '@/domain/training/entities';
import { currentSplitPaceSecondsPerKm, dashboardRecordingCopy } from '@/features/execution/liveWorkoutPresentation';
import { TortoRouteMap, type TortoCoordinate } from './TortoRouteMap';
import { distanceUnit, formatTrackerDistance, formatTrackerPace, formatTrackerTime, paceUnit } from './trackerFormatting';
import { WorkoutSplitStrip } from './WorkoutSplitStrip';

export function MapWorkout({ mode, metrics, units, timerOnly, operation, segments, message, error, onPause, onResume, onFinish, onDiscard }: {
  mode: 'run' | 'walk'; metrics: LiveRunMetrics; units: UnitSystem; timerOnly: boolean; operation: TrackerUiOperation;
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
  const controls = trackerControlState(metrics.recordingState, operation);
  const partial = metrics.currentPartialKm;
  const split = !operation && !timerOnly ? currentSplitPaceSecondsPerKm(metrics) : null;
  const review = metrics.recordingState === 'interrupted' || metrics.recordingState === 'error';
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [top, setTop] = useState(120);
  const [bottom, setBottom] = useState(0);
  const stats = expanded || timerOnly;
  const compact = height < 500;
  const controlSpace = (paused || review ? 128 : 76) + insets.bottom;
  const mapSpace = Math.max(0, Math.min(150, height * 0.23, height - top - controlSpace - 88));
  const gutter = Math.max(insets.left, insets.right) + 18;
  // Keep the live camera, attribution and recenter button in the unobscured area.
  const viewport = useMemo(() => ({
    top, bottom: expanded ? insets.bottom : Math.min(bottom, Math.max(0, height - top - mapSpace)), left: insets.left, right: insets.right,
    expanded,
  }), [top, bottom, height, mapSpace, expanded, insets.bottom, insets.left, insets.right]);
  const title = timerOnly ? 'Timer' : mode === 'walk' ? 'Outdoor walk' : 'Outdoor run';
  const staleFix = !timerOnly && metrics.recordingState === 'recording' && (age === null || age >= 10);

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      {!timerOnly && (
        <View style={StyleSheet.absoluteFill} testID="workout-map-pane" pointerEvents={expanded ? 'none' : 'auto'}>
          <TortoRouteMap light segments={segments} showUserLocation routeColor="#FF5B0A" viewport={viewport} />
        </View>
      )}
      <View style={[styles.top, { paddingTop: insets.top + (compact ? 0 : 8), paddingHorizontal: gutter }]}
        onLayout={event => setTop(event.nativeEvent.layout.height)}>
        <WorkoutHeader title={title} status={status} quality={quality} paused={paused}
          expanded={expanded} timerOnly={timerOnly} onToggle={() => { haptic('selection'); setExpanded(value => !value); }} />
      </View>
      {!stats && <View pointerEvents="none" style={{ flexGrow: 1, minHeight: mapSpace, backgroundColor: 'rgba(252,250,246,0.09)' }} />}
      <Reveal replayKey={stats ? 1 : 0} style={[styles.panel, stats && styles.stats, { paddingHorizontal: gutter, marginBottom: expanded ? insets.bottom + 28 : 0 }]}
        testID={stats ? 'fullscreen-workout-metrics' : undefined}
        onLayout={event => { if (!stats) setBottom(event.nativeEvent.layout.height); }}>
        {!stats && <View pointerEvents="none" style={styles.fade} />}
        <ScrollView style={[styles.scroll, stats && styles.grow]} contentContainerStyle={[styles.content, stats && styles.statsContent]}
          key={stats ? 'stats' : 'map'} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
          {review && <Text accessibilityRole="alert" style={styles.error}>Recording needs review. Finish to save your recorded progress.</Text>}
          {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          {message && <Text accessibilityLiveRegion="polite" style={styles.note}>{message}</Text>}
          {staleFix && <Text style={styles.note}>{age === null ? 'No recorded fix yet' : age < 60 ? `Last fix ${age}s ago` : `Last fix ${Math.floor(age / 60)}m ago`}</Text>}
          <WorkoutFace time={formatTrackerTime(metrics.activeElapsedMs)}
            distance={formatTrackerDistance(metrics.distanceMeters, units)} unit={distanceUnit(units)}
            pace={formatTrackerPace(metrics.averagePaceSecPerKm, units)}
            splitPace={formatTrackerPace(split, units)} paceUnit={paceUnit(units)}
            expanded={expanded} timerOnly={timerOnly}
            progress={partial ? { km: partial.kilometre, meters: partial.distanceMeters } : null}
            splits={<WorkoutSplitStrip light metrics={metrics} timerOnly={timerOnly} updating={operation !== null} units={units} />} />
        </ScrollView>
        <View style={[styles.actions, { paddingBottom: expanded ? 0 : insets.bottom + 8 }]}>
          <WorkoutActions primary={controls.pauseVisible ? 'pause' : controls.resumeVisible ? 'resume' : null}
            primaryLabel={controls.pauseVisible ? operation === 'pausing' ? 'Pausing…' : 'Pause' : controls.resumeLabel}
            showFinish={controls.finishVisible && !controls.pauseVisible}
            finishLabel={operation === 'finishing' ? 'Saving…' : 'Finish'}
            showDiscard={metrics.recordingState !== 'recording'} busy={operation !== null}
            onPause={onPause} onResume={onResume} onFinish={onFinish} onDiscard={onDiscard} />
        </View>
      </Reveal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FCFAF6' },
  top: { paddingBottom: 12, backgroundImage: 'linear-gradient(180deg, #FCFAF6, rgba(252,250,246,0.64))' },
  fade: { position: 'absolute', top: -24, height: 24, left: 0, right: 0, backgroundImage: 'linear-gradient(180deg, rgba(252,250,246,0), rgba(252,250,246,0.74))' },
  panel: { flexShrink: 1, backgroundImage: 'linear-gradient(180deg, rgba(252,250,246,0.76), rgba(252,250,246,0.94) 82%)' },
  stats: { flex: 1, backgroundColor: 'rgba(252,250,246,0.35)' },
  grow: { flexGrow: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { width: '100%', alignSelf: 'center', maxWidth: 560, paddingVertical: 10, gap: 6 },
  statsContent: { flexGrow: 1, justifyContent: 'center' },
  actions: { width: '100%', alignSelf: 'center', maxWidth: 560, paddingTop: 10 },
  note: { textAlign: 'center', color: '#59534D', fontSize: 13 },
  error: { textAlign: 'center', color: '#A12F19', fontSize: 14, fontWeight: '600' },
});
