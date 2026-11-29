import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';

import { discardTracker, finishTracker, pauseTracker, recoverTracker, resumeTracker, startTracker, subscribeTracker, type TrackerSnapshot } from '@/application/workoutTracker';
import { AppText } from '@/design/components';
import { researchWorkoutReturnRoute } from '@/application/researchWorkoutFlow';
import { trackerColors } from '@/features/tracker/trackerTheme';
import { TrackerSetup } from '@/features/tracker/TrackerSetup';
import { useTrackerUnits } from '@/features/tracker/useTrackerUnits';
import { liveRunMetrics } from '@/application/liveRunMetrics';
import { experimental5kPreviewEnabled } from '@/config/experimental5kPreview';
import { type TrackerUiOperation } from '@/domain/tracking/controls';
import { LiveWorkoutControls, LiveWorkoutDashboard } from '@/features/execution/LiveWorkoutDashboard';
import { LiveWorkoutScreen } from '@/features/execution/LiveWorkoutScreen';

export default function RunScreen() {
  const params = useLocalSearchParams<{ mode?: string; researchBlockId?: string; assignmentId?: string }>();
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
  const recover = async () => { setRecovering(true); setRecoveryFailed(false); setError(null); try { const value = await recoverTracker(); setTracker(value); } catch { setRecoveryFailed(true); setError('The saved recording could not be recovered. Retry before starting a new activity.'); } finally { setRecovering(false); } };
  useEffect(() => { let active = true; const unsubscribe = subscribeTracker(value => { if (active) setTracker(value); }); void recoverTracker().then(value => { if (active) setTracker(value); }).catch(() => { if (active) { setRecoveryFailed(true); setError('The saved recording could not be recovered. Retry before starting a new activity.'); } }).finally(() => { if (active) setRecovering(false); }); const timer = setInterval(() => setNow(Date.now()), 1000); return () => { active = false; unsubscribe(); clearInterval(timer); }; }, []);
  const run = async (action: () => Promise<void>, phase: Exclude<TrackerUiOperation, null>) => { if (operation.current) return; operation.current = true; setWorkingAction(phase); setError(null); try { await action(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'The recording could not be updated.'); } finally { operation.current = false; setWorkingAction(null); } };
  const start = () => run(() => startTracker({ mode, timerOnly: false, ...(experimental5kPreviewEnabled && params.researchBlockId && params.assignmentId ? { researchCheckIn: { blockId: params.researchBlockId, assignmentId: params.assignmentId } } : {}) }), 'starting');
  const finish = () => run(async () => {
    const saved = await finishTracker();
    const checkIn = saved.researchCheckIn ?? (params.researchBlockId && params.assignmentId ? { blockId: params.researchBlockId, assignmentId: params.assignmentId } : null);
    router.replace(checkIn ? researchWorkoutReturnRoute({ ...checkIn, trackingSessionId: saved.session.id }) as Href : { pathname: '/activity/[activityId]', params: { activityId: saved.session.id } } as Href);
  }, 'finishing');
  const discard = () => Alert.alert('Discard this recording?', 'The run will not appear in local History.', [{ text: 'Keep recording', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: () => { void run(async () => { await discardTracker(); router.replace('/'); }, 'discarding'); } }]);
  const metrics = tracker ? liveRunMetrics(tracker, now) : null;
  if (tracker && metrics) {
    return <LiveWorkoutScreen key={tracker.session.id} controls={<LiveWorkoutControls metrics={metrics} operation={workingAction} onPause={() => { void run(pauseTracker, 'pausing'); }} onResume={() => { void run(resumeTracker, 'resuming'); }} onFinish={() => { void finish(); }} />}>
      <LiveWorkoutDashboard metrics={metrics} units={units} timerOnly={tracker.timerOnly} operation={workingAction} onFinish={() => { void finish(); }} showControls={false} />
      {tracker.message && <AppText accessibilityLiveRegion="polite" style={styles.liveMessage}>{tracker.message}</AppText>}
      {error && <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText>}
      <Pressable disabled={working} accessibilityRole="button" accessibilityLabel="Discard recording" onPress={discard} style={styles.discard}><AppText style={styles.discardText}>Discard recording</AppText></Pressable>
    </LiveWorkoutScreen>;
  }
  return <LiveWorkoutScreen key="setup" controls={null}><TrackerSetup mode={mode} onModeChange={setMode} onStart={() => { if (!recovering && !recoveryFailed) void start(); }} onBack={() => router.back()} working={working} recovering={recovering} recoveryFailed={recoveryFailed} onRetry={() => { void recover(); }} error={error} /></LiveWorkoutScreen>;
}

const styles = StyleSheet.create({ error: { color: trackerColors.danger, paddingVertical: 12 }, liveMessage: { color: trackerColors.muted, paddingVertical: 12 }, discard: { alignItems: 'center', minHeight: 48, justifyContent: 'center' }, discardText: { color: trackerColors.muted, fontSize: 13 } });
