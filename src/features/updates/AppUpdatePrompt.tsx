import { useEffect, useRef, useState } from 'react';
import { AppState, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSegments } from 'expo-router';
import { isEnabled, reloadAsync, useUpdates } from 'expo-updates';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { subscribeTracker } from '@/application/workoutTracker';
import { AppText, Button } from '@/design/components';
import { colors, elevation, glass, journey, premiumRadius, radius, spacing } from '@/design/tokens';

export function AppUpdatePrompt() {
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
    <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={dismiss}>
      <View style={[styles.backdrop, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.panel} accessibilityViewIsModal>
          <ScrollView bounces={false} contentContainerStyle={styles.content}>
            <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <AppText style={styles.iconText}>↻</AppText>
            </View>
            <View style={styles.message}>
              <AppText variant="title" accessibilityRole="header">Update ready</AppText>
              <AppText style={styles.description}>
                {restartState === 'failed'
                  ? 'Torto couldn’t restart. Try again, or close and reopen the app to apply the update.'
                  : 'Restart Torto to apply the update. You can also apply it next time you open the app.'}
              </AppText>
            </View>
            <View style={styles.actions}>
              <Button
                label={restarting ? 'Restarting…' : restartState === 'failed' ? 'Try again' : 'Restart now'}
                onPress={restart}
                disabled={restarting}
              />
              <Button label="Later" tone="quiet" onPress={dismiss} disabled={restarting} />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.overlay,
  },
  panel: {
    width: '100%',
    maxWidth: 392,
    flexShrink: 1,
    backgroundColor: colors.canvas,
    backgroundImage: glass.sheen,
    borderRadius: premiumRadius.hero,
    borderWidth: 1,
    borderColor: glass.edge,
    borderTopColor: glass.highlight,
    ...elevation.floating,
  },
  content: { gap: spacing.md, padding: spacing.lg },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: glass.edge,
  },
  iconText: { color: glass.accent, fontSize: 26, lineHeight: 30, fontWeight: '700' },
  message: { gap: spacing.xs },
  description: { color: journey.mutedInk },
  actions: { gap: spacing.xxs, marginTop: spacing.xs },
});
