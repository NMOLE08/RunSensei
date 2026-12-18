import { useIsFocused, useRouter, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { discardTracker, finishTracker, pauseTracker, recoverTracker, resumeTracker, startTracker, subscribeTracker, type TrackerSnapshot } from '@/application/workoutTracker';
import { AppText } from '@/design/components';
import { researchWorkoutReturnRoute } from '@/application/researchWorkoutFlow';
import { trackerColors } from '@/features/tracker/trackerTheme';
import { TrackerSetup } from '@/features/tracker/TrackerSetup';
import { useTrackerUnits } from '@/features/tracker/useTrackerUnits';
import { liveRunMetrics } from '@/application/liveRunMetrics';
import { experimental5kPreviewEnabled } from '@/config/experimental5kPreview';
import { type TrackerUiOperation } from '@/domain/tracking/controls';
import { MapWorkout } from '@/features/tracker/MapWorkout';
import { useLiveRoute } from '@/features/tracker/useLiveRoute';
import { LiveWorkoutScreen } from '@/features/execution/LiveWorkoutScreen';
import { consumeCoachRun } from '@/application/coachRunIntent';
import { posthog, posthogLogger } from '@/config/posthog';

export default function RunScreen() {
  const router = useRouter();
  const focused = useIsFocused();
  const params = useLocalSearchParams<{ mode?: string; direct?: string; autostart?: string; researchBlockId?: string; assignmentId?: string }>();
  const { units } = useTrackerUnits();
  const [recovering, setRecovering] = useState(true);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const [mode, setMode] = useState<'run' | 'walk'>(params.mode === 'walk' ? 'walk' : 'run');
  const [tracker, setTracker] = useState<TrackerSnapshot | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [workingAction, setWorkingAction] = useState<TrackerUiOperation>(null);
  const working = workingAction !== null;
  const operation = useRef(false);
  const autostarted = useRef(false);
  const authorizedAutostart = useRef(consumeCoachRun(params.mode === 'walk' ? 'walk' : params.mode === 'run' ? 'run' : undefined));
  const recover = async () => { setRecovering(true); setRecoveryFailed(false); setError(null); try { const value = await recoverTracker(); setTracker(value); } catch { setRecoveryFailed(true); setError('The saved recording could not be recovered. Retry before starting a new activity.'); } finally { setRecovering(false); } };
  useEffect(() => {
    let active = true;
    let latest: TrackerSnapshot | null = null;
    const unsubscribe = subscribeTracker(value => { latest = value; if (active) { setTracker(value); if (value) setRecovering(false); } });
    if (!latest) void recoverTracker().then(value => { if (active) setTracker(value); }).catch(() => { if (active && !latest) { setRecoveryFailed(true); setError('The saved recording could not be recovered. Retry before starting a new activity.'); } }).finally(() => { if (active) setRecovering(false); });
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => { active = false; unsubscribe(); clearInterval(timer); };
  }, []);
  const run = useCallback(async (action: () => Promise<void>, phase: Exclude<TrackerUiOperation, null>) => { if (operation.current) return; operation.current = true; setWorkingAction(phase); setError(null); try { await action(); } catch (caught) { posthogLogger?.error('tracker action failed', { phase, error_type: caught instanceof Error ? caught.name : 'unknown' }); setError(caught instanceof Error ? caught.message : 'The recording could not be updated.'); } finally { operation.current = false; setWorkingAction(null); } }, []);
  const start = useCallback(() => run(async () => { await startTracker({ mode, timerOnly: false, ...(experimental5kPreviewEnabled && params.researchBlockId && params.assignmentId ? { researchCheckIn: { blockId: params.researchBlockId, assignmentId: params.assignmentId } } : {}) }); posthog?.capture('workout_started', { mode, is_research_checkin: Boolean(params.researchBlockId && params.assignmentId) }); }, 'starting'), [mode, params.researchBlockId, params.assignmentId, run]);
  useEffect(() => {
    if (params.autostart !== '1' || !authorizedAutostart.current || recovering || recoveryFailed || tracker || autostarted.current) return;
    autostarted.current = true;
    void start();
  }, [params.autostart, recovering, recoveryFailed, tracker, start]);
  const finish = () => run(async () => {
    const saved = await finishTracker();
    posthog?.capture('workout_finished', { mode: saved.session.mode, timer_only: saved.timerOnly, distance_meters: saved.session.distanceMeters });
    posthogLogger?.info('workout recording saved', { mode: saved.session.mode, timer_only: saved.timerOnly });
    const checkIn = saved.researchCheckIn ?? (params.researchBlockId && params.assignmentId ? { blockId: params.researchBlockId, assignmentId: params.assignmentId } : null);
    router.replace(checkIn
      ? researchWorkoutReturnRoute({ ...checkIn, trackingSessionId: saved.session.id }) as Href
      : `/activity/${encodeURIComponent(saved.session.id)}` as Href);
  }, 'finishing');
  const discard = () => Alert.alert('Discard this recording?', 'The run will not appear in local History.', [{ text: 'Keep recording', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: () => { void run(async () => { await discardTracker(); posthog?.capture('workout_discarded'); router.replace('/'); }, 'discarding'); } }]);
  const route = useLiveRoute(tracker && !tracker.timerOnly ? tracker.session : null, focused);
  const metrics = tracker ? liveRunMetrics(tracker, now) : null;
  if (tracker && metrics) {
    return <MapWorkout key={tracker.session.id} metrics={metrics} units={units} timerOnly={tracker.timerOnly} operation={workingAction} segments={route} message={tracker.message} error={error}
      onPause={() => { void run(pauseTracker, 'pausing'); }} onResume={() => { void run(resumeTracker, 'resuming'); }} onFinish={() => { void finish(); }} onDiscard={discard} />;
  }
  if (params.direct === '1') {
    return <LiveWorkoutScreen key="opening" controls={null}>
      <View style={styles.opening}>
        <AppText style={styles.openingText}>{recovering ? 'Opening your workout…' : error ?? 'This workout is no longer active.'}</AppText>
        {!recovering && <Pressable accessibilityRole="button" accessibilityLabel={recoveryFailed ? 'Try opening workout again' : 'Return to Tracker'} onPress={() => { if (recoveryFailed) void recover(); else router.replace('/tracker' as Href); }} style={styles.openingAction}><AppText style={styles.openingActionText}>{recoveryFailed ? 'Try again' : 'Return to Tracker'}</AppText></Pressable>}
      </View>
    </LiveWorkoutScreen>;
  }
  return <LiveWorkoutScreen key="setup" controls={null}><TrackerSetup mode={mode} onModeChange={setMode} onStart={() => { if (!recovering && !recoveryFailed) void start(); }} onBack={() => router.back()} working={working} recovering={recovering} recoveryFailed={recoveryFailed} onRetry={() => { void recover(); }} error={error} /></LiveWorkoutScreen>;
}

const styles = StyleSheet.create({
  error: { color: trackerColors.danger, paddingVertical: 12 },
  opening: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 20, paddingHorizontal: 24 },
  openingText: { color: trackerColors.text, fontSize: 18, textAlign: 'center' },
  openingAction: { minHeight: 48, paddingHorizontal: 20, justifyContent: 'center', borderRadius: 12, backgroundColor: trackerColors.surface },
  openingActionText: { color: trackerColors.text, fontSize: 16, fontWeight: '700' },
  liveMessage: { color: trackerColors.muted, paddingVertical: 12 },
  recordingActions: { gap: 10 },
  discard: { alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: 16 },
  discardText: { color: trackerColors.muted, fontSize: 15, fontWeight: '700' },
  discardPressed: { opacity: .8 },
  discardDisabled: { opacity: .5 },
});
