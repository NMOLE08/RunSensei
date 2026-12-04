import { router, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AnimatedIcon } from '@/design/AnimatedIcon';
import { AppText, Button, Card, ContourDecoration, Screen } from '@/design/components';
import { colors, spacing } from '@/design/tokens';

/** The light Run tab is the home screen; the dark tracker has its own route. */
export function RunHome() {
  return <Screen backgroundColor={colors.canvas}>
    <View style={styles.intro}>
      <AppText variant="meta">RUNSENSEI · TODAY</AppText>
      <AppText style={styles.title}>Ready when you are.</AppText>
      <AppText style={styles.subtitle}>Open the tracker when you are ready to head out.</AppText>
    </View>

    <Card style={styles.hero}>
      <ContourDecoration />
      <View style={styles.heroTop}>
        <View style={styles.icon}><AnimatedIcon name="location" size={30} /></View>
        <AppText variant="meta">OUTDOOR TRAINING</AppText>
      </View>
      <AppText style={styles.heroTitle}>A little further,{`\n`}today.</AppText>
      <AppText style={styles.heroCopy}>GPS waits for a reliable signal before your timer begins.</AppText>
      <Button label="Start a run" tone="accent" onPress={() => router.push('/tracker' as Href)} />
    </Card>

    <Card style={styles.activity}>
      <AppText variant="meta">CHOOSE AN ACTIVITY</AppText>
      <AppText variant="section">Go at your pace.</AppText>
      <AppText style={styles.activityCopy}>The tracker is ready for an outdoor run or walk.</AppText>
      <Button label="Start a walk" tone="secondary" onPress={() => router.push('/run?mode=walk' as Href)} />
    </Card>
  </Screen>;
}

const styles = StyleSheet.create({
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
