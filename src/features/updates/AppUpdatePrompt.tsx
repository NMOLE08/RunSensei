import { useMotionEnabled } from '@/design/Motion';
import { useEffect, useRef, useState } from 'react';
import { AppState, Modal, StyleSheet, View } from 'react-native';
import { useSegments } from 'expo-router';
import { isEnabled, reloadAsync, useUpdates } from 'expo-updates';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { subscribeTracker } from '@/application/workoutTracker';
import { UpdateCard } from './UpdateCard';

export function AppUpdatePrompt() {
  const motion = useMotionEnabled();
  const { isUpdatePending, isRestarting } = useUpdates();
  const [section] = useSegments();
  const insets = useSafeAreaInsets();
  const [appState, setAppState] = useState(AppState.currentState);
  const [workoutInProgress, setWorkoutInProgress] = useState(true);
  const [dismissed, setDismissed] = useState(false);
  const [restartState, setRestartState] = useState<'ready' | 'restarting' | 'failed'>('ready');
  const restartRequested = useRef(false);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    return () => subscription.remove();
  }, []);

  useEffect(() => subscribeTracker((snapshot) => {
    const status = snapshot?.session.status;
    setWorkoutInProgress(status === 'preparing' || status === 'recording' || status === 'paused' || status === 'interrupted' || status === 'finishing');
  }), []);

  const restarting = restartState === 'restarting' || isRestarting;
  const canPrompt = isEnabled && isUpdatePending && !dismissed
    && appState === 'active' && section === '(tabs)' && !workoutInProgress;

  function dismiss() {
    if (!restartRequested.current && !isRestarting) setDismissed(true);
  }

  function restart() {
    if (!canPrompt || isRestarting || restartRequested.current) return;

    restartRequested.current = true;
    setRestartState('restarting');
    void reloadAsync().catch(() => {
      restartRequested.current = false;
      setRestartState('failed');
    });
  }

  if (!canPrompt && restartState !== 'restarting') return null;

  return (
    <Modal transparent animationType={motion ? 'fade' : 'none'} statusBarTranslucent navigationBarTranslucent onRequestClose={dismiss}>
      <View style={[styles.backdrop, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <UpdateCard restarting={restarting} failed={restartState === 'failed'} onRestart={restart} onLater={dismiss} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 22, backgroundColor: 'rgba(34, 26, 19, 0.44)',
  },
});
