import { useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { useSegments } from 'expo-router';
import { isEnabled, reloadAsync, useUpdates } from 'expo-updates';
import { subscribeTracker } from '@/application/workoutTracker';

export function AppUpdatePrompt() {
  const { isUpdatePending, isRestarting } = useUpdates();
  const [section] = useSegments();
  const [appState, setAppState] = useState(AppState.currentState);
  const [workoutInProgress, setWorkoutInProgress] = useState(true);
  const prompted = useRef(false);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    return () => subscription.remove();
  }, []);

  useEffect(() => subscribeTracker((snapshot) => {
    const status = snapshot?.session.status;
    setWorkoutInProgress(status === 'preparing' || status === 'recording' || status === 'paused' || status === 'interrupted' || status === 'finishing');
  }), []);

  useEffect(() => {
    if (!isEnabled || !isUpdatePending || isRestarting || prompted.current) return;
    if (appState !== 'active' || section !== '(tabs)' || workoutInProgress) return;

    prompted.current = true;
    Alert.alert(
      'Update ready',
      'The latest version has downloaded. Restart Torto to apply it, or keep using the app and let it update the next time you reopen it.',
      [
        { text: 'Later', style: 'cancel' },
        {
          text: 'Restart now',
          onPress: () => {
            void reloadAsync().catch(() => {
              Alert.alert('Restart Torto to update', 'Close Torto completely, then open it again to apply the update.');
            });
          },
        },
      ],
    );
  }, [appState, isRestarting, isUpdatePending, section, workoutInProgress]);

  return null;
}
