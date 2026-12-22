import { MotionPressable, Reveal, useMotionEnabled } from '@/design/Motion';
import { StatusBar } from 'expo-status-bar';
import { router, usePathname } from 'expo-router';
import { getItemAsync, setItemAsync } from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { trackEvent } from '@/services/telemetry/events';
import { AppText } from './JourneyKit';
import { spacing } from '@/design/tokens';

const steps = [
  {
    title: 'Home',
    heading: 'Meet your coach',
    path: '/',
    copy: 'Ask your coach a question or see what’s on for today.',
  },
  {
    title: 'Tracker',
    heading: 'Take your first step',
    path: '/tracker',
    copy: 'Start a run or walk here. Follow your route, distance and pace as you move.',
  },
  {
    title: 'Plan',
    heading: 'Look ahead',
    path: '/plan',
    copy: 'See your workouts and rest days, or check which plans are available.',
  },
  {
    title: 'History',
    heading: 'See how far you’ve come',
    path: '/history',
    copy: 'Every saved run and walk lives here. Look back at a route or see how your splits changed.',
  },
] as const;

const tourKey = (ownerId: string) => `torto.firstTour.${ownerId}`;

export async function queueNewUserTour(ownerId: string) {
  if ((await getItemAsync(tourKey(ownerId))) !== 'done') {
    await setItemAsync(tourKey(ownerId), 'pending');
  }
}

export function NewUserTour({ ownerId }: { ownerId: string }) {
  const motion = useMotionEnabled();
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const index = selectedStep ?? (pending && pathname === '/' ? 0 : null);

  useEffect(() => {
    let active = true;
    void getItemAsync(tourKey(ownerId))
      .then((value) => {
        if (active) setPending(value === 'pending');
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [ownerId]);

  useEffect(() => {
    if (index !== null) trackEvent('welcome_tour_step_viewed', { step: index + 1 });
  }, [index]);

  function finish(outcome: 'completed' | 'skipped') {
    if (index !== null) trackEvent('welcome_tour_dismissed', { outcome, step: index + 1 });
    setPending(false);
    setSelectedStep(null);
    void setItemAsync(tourKey(ownerId), 'done').catch(() => undefined);
  }

  function goTo(nextIndex: number) {
    setSelectedStep(nextIndex);
    router.navigate(steps[nextIndex].path);
  }

  if (index === null) return null;

  return (
    <Modal transparent animationType={motion ? 'fade' : 'none'} statusBarTranslucent onRequestClose={() => finish('skipped')}>
      <TourPanel index={index} goTo={goTo} finish={finish} />
    </Modal>
  );
}

// Preview the same tour cards without visiting live tabs or setting the account’s tour flag.
export function ReplayTour({ onExit }: { onExit: () => void }) {
  const [index, setIndex] = useState(0);
  return <TourPanel index={index} goTo={setIndex} finish={onExit} preview />;
}

function TourPanel({
  index,
  goTo,
  finish,
  preview = false,
}: {
  index: number;
  goTo: (step: number) => void;
  finish: (outcome: 'completed' | 'skipped') => void;
  preview?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const step = steps[index];
  const last = index === steps.length - 1;
  return (
    <View
      style={[
        styles.overlay,
        { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + (preview ? spacing.sm : 88) },
        preview && styles.preview,
      ]}
    >
      {preview && <StatusBar style="dark" />}
      <Reveal replayKey={index} style={styles.panel} accessibilityViewIsModal>
        <ScrollView bounces={false} contentContainerStyle={styles.content}>
          <AppText variant="meta" style={styles.eyebrow}>
            {step.title} · {index + 1} OF {steps.length}
          </AppText>
          <AppText variant="title" accessibilityLiveRegion="polite">
            {step.heading}
          </AppText>
          <AppText style={styles.copy}>{step.copy}</AppText>
          <View style={styles.sections}>
            {steps.map((item, position) => (
              <MotionPressable
                key={item.path}
                accessibilityRole="button"
                accessibilityState={{ selected: position === index }}
                onPress={() => goTo(position)}
                style={[styles.section, position === index && styles.selectedSection]}
              >
                <AppText style={[styles.sectionText, position === index && styles.selectedSectionText]}>
                  {item.title}
                </AppText>
              </MotionPressable>
            ))}
          </View>
          <View style={styles.actions}>
            <MotionPressable accessibilityRole="button" onPress={() => finish('skipped')} style={styles.skip}>
              <AppText style={styles.actionText}>{preview ? 'Exit preview' : 'Skip tour'}</AppText>
            </MotionPressable>
            <MotionPressable
              accessibilityRole="button"
              onPress={() => (last ? finish('completed') : goTo(index + 1))}
              style={styles.next}
            >
              <AppText style={styles.nextText}>{last ? 'Done' : 'Next →'}</AppText>
            </MotionPressable>
          </View>
        </ScrollView>
      </Reveal>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    backgroundColor: 'rgba(39,29,20,0.32)',
  },
  preview: { justifyContent: 'center', backgroundColor: '#FCFAF6' },
  panel: {
    width: '100%',
    maxWidth: 440,
    flexShrink: 1,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#E9E2D9',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  content: { padding: 20, gap: 12 },
  eyebrow: { color: '#C44209' },
  copy: { color: '#68615B' },
  sections: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xxs, marginTop: spacing.xs },
  section: {
    minHeight: 44,
    flexGrow: 1,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E9E2D9',
  },
  selectedSection: { backgroundColor: '#C44209', borderColor: '#C44209' },
  sectionText: { color: '#51473D', fontSize: 12, fontWeight: '700' },
  selectedSectionText: { color: '#FFFFFF' },
  actions: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center', justifyContent: 'space-between' },
  skip: { minHeight: 44, paddingHorizontal: spacing.xs, justifyContent: 'center' },
  next: {
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
    backgroundColor: '#C44209',
    borderRadius: 24,
  },
  actionText: { color: '#68615B', fontWeight: '700' },
  nextText: { color: '#FFFFFF', fontWeight: '800' },
});
