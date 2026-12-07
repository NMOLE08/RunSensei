import { router, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AnimatedIcon } from '@/design/AnimatedIcon';
import { AppText, Button, Card, ContourDecoration, Screen } from '@/design/components';
import { colors, spacing } from '@/design/tokens';
import { recoverTracker, startTracker } from '@/application/workoutTracker';

type StartMode = 'run' | 'walk';

/** The light Run tab is the home screen; the dark tracker has its own route. */
export function RunHome() {
  const startingRef = useRef(false);
  const [starting, setStarting] = useState(false);
  const [attempt, setAttempt] = useState<StartMode | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  // Starts the GPS workout here on Home, then opens the live workout. An already
  // active recording is reopened instead of starting a second one.
  const start = async (mode: StartMode) => {
    if (startingRef.current) return;
    startingRef.current = true;
    setAttempt(mode);
    setStarting(true);
    setStartError(null);
    try {
      if (!await recoverTracker()) await startTracker({ mode, timerOnly: false });
      if (!await recoverTracker()) throw new Error('The workout could not be opened. Please try again.');
      router.push('/run?direct=1' as Href);
    } catch (error) {
      setStartError(error instanceof Error ? error.message : 'The workout could not start. Please try again.');
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  };

  // Pending GPS and error copy stay on Home, attached to the button that was pressed.
  const status = (mode: StartMode) => attempt !== mode ? null
    : starting
      ? <AppText accessibilityLiveRegion="polite" style={styles.note}>Finding a reliable GPS signal. Your timer has not started yet.</AppText>
      : startError
        ? <AppText accessibilityRole="alert" style={styles.error}>{startError}</AppText>
        : null;

  return <Screen backgroundColor={colors.canvas}>
    <View style={styles.intro}>
      <AppText variant="meta">RUNSENSEI · TODAY</AppText>
      <AppText style={styles.title}>Ready when you are.</AppText>
      <AppText style={styles.subtitle}>These buttons start your run or walk right here.</AppText>
    </View>

    <Card style={styles.hero}>
      <ContourDecoration />
      <View style={styles.heroTop}>
        <View style={styles.icon}><AnimatedIcon name="location" size={30} /></View>
        <AppText variant="meta">OUTDOOR TRAINING</AppText>
      </View>
      <AppText style={styles.heroTitle}>A little further,{`\n`}today.</AppText>
      <AppText style={styles.heroCopy}>GPS waits for a reliable signal before your timer begins.</AppText>
      <Button label="Start a run" tone="accent" accessibilityHint="Starts a GPS run and opens the live workout." disabled={starting} onPress={() => { void start('run'); }} />
      {status('run')}
    </Card>

    <Card style={styles.activity}>
      <AppText variant="meta">CHOOSE AN ACTIVITY</AppText>
      <AppText variant="section">Go at your pace.</AppText>
      <AppText style={styles.activityCopy}>The tracker is ready for an outdoor run or walk.</AppText>
      <Button label="Start a walk" tone="secondary" accessibilityHint="Starts a GPS walk and opens the live workout." disabled={starting} onPress={() => { void start('walk'); }} />
      {status('walk')}
    </Card>
  </Screen>;
}

const styles = StyleSheet.create({
  note: { color: colors.mutedInk, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  error: { color: colors.error, fontSize: 13, lineHeight: 19 },
  intro: { gap: spacing.sm, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  title: { color: colors.ink, fontSize: 43, fontWeight: '800', letterSpacing: -1.5, lineHeight: 49 },
  subtitle: { color: colors.mutedInk, fontSize: 18, lineHeight: 26 },
  hero: { backgroundColor: '#4b593b', borderColor: colors.butter, borderRadius: 30, gap: spacing.lg, padding: spacing.lg },
  heroTop: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  icon: { alignItems: 'center', backgroundColor: colors.surface, borderRadius: 32, height: 64, justifyContent: 'center', width: 64 },
  heroTitle: { color: colors.ink, fontSize: 35, fontWeight: '800', letterSpacing: -1.1, lineHeight: 40 },
  heroCopy: { color: colors.mutedInk, fontSize: 16, lineHeight: 24, maxWidth: 330 },
  activity: { backgroundColor: '#4b593b', gap: spacing.sm },
  activityCopy: { color: colors.mutedInk },
});
