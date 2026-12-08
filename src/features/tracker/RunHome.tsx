import { useRouter, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Button, Card, Screen } from '@/design/components';
import { colors, spacing } from '@/design/tokens';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import { recoverTracker, startTracker } from '@/application/workoutTracker';

type StartMode = 'run' | 'walk';

export function RunHome() {
  const router = useRouter();
  const coach = useSelectedCoach();
  const [focused, setFocused] = useState(false);
  const [heroVisible, setHeroVisible] = useState(true);
  const heroBottom = useRef(0);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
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

  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  return <Screen scroll={false}>
    <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} scrollEventThrottle={32} onScroll={event => setHeroVisible(event.nativeEvent.contentOffset.y < heroBottom.current)}>
      <View style={styles.intro}>
        <AppText style={styles.eyebrow}>{date.toUpperCase()}</AppText>
        <AppText style={styles.title}>Ready when{`\n`}you are.</AppText>
        <AppText style={styles.subtitle}>Start a run or walk when you are ready.</AppText>
      </View>
      <View onLayout={event => { heroBottom.current = event.nativeEvent.layout.y + event.nativeEvent.layout.height; }}>
        <Card style={styles.hero}>
          <View style={styles.heroRow}>
            <View style={styles.heroCopy}>
              <AppText style={styles.eyebrow}>OUTDOOR TRAINING</AppText>
              <AppText style={styles.heroTitle}>A little further,{`\n`}today.</AppText>
              <AppText style={styles.copy}>GPS waits for a reliable signal before your timer begins.</AppText>
            </View>
            {coach && <View pointerEvents="none" style={styles.coach}><CoachRiveAnimation coach={coach} kind="waiting" active={focused && heroVisible} /></View>}
          </View>
          <Button label="Start a run" accessibilityHint="Starts a GPS run and opens the live workout." disabled={starting} onPress={() => { void start('run'); }} />
          {status('run')}
        </Card>
      </View>
      <View style={styles.walk}>
        <AppText variant="section">Go at your pace.</AppText>
        <AppText style={styles.copy}>The tracker is ready for an outdoor run or walk.</AppText>
        <Button label="Start a walk" tone="secondary" accessibilityHint="Starts a GPS walk and opens the live workout." disabled={starting} onPress={() => { void start('walk'); }} />
        {status('walk')}
      </View>
    </ScrollView>
  </Screen>;
}

const styles = StyleSheet.create({
  page: { alignSelf: 'center', width: '100%', maxWidth: 760, padding: 20, paddingBottom: 36, gap: spacing.lg },
  intro: { gap: 10, paddingTop: 12, paddingBottom: 6 },
  eyebrow: { color: colors.mutedInk, fontSize: 10, lineHeight: 16, letterSpacing: 1.1, fontWeight: '700' },
  title: { color: colors.ink, fontSize: 36, fontWeight: '800', letterSpacing: -1.3, lineHeight: 41 },
  subtitle: { color: colors.mutedInk, fontSize: 14, lineHeight: 21 },
  hero: { backgroundColor: colors.surface, borderRadius: 26, gap: spacing.md, padding: 20 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroCopy: { flex: 1, gap: 12 },
  heroTitle: { color: colors.ink, fontSize: 26, lineHeight: 31, fontWeight: '700', letterSpacing: -0.6 },
  copy: { color: colors.mutedInk, fontSize: 14, lineHeight: 21 },
  coach: { width: 108, height: 160, alignSelf: 'flex-end' },
  note: { color: colors.mutedInk, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  error: { color: colors.error, fontSize: 13, lineHeight: 19 },
  walk: { gap: 10, paddingTop: 4 },
});
