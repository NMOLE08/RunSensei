import { router, usePathname } from 'expo-router';
import { getItemAsync, setItemAsync } from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { trackEvent } from '@/services/telemetry/events';
import { AppText } from '@/design/components';
import { colors, glass, spacing } from '@/design/tokens';

const steps = [
  { title: 'Home', path: '/', copy: 'Talk to your coach about your training, ask what’s next, or start a run or walk.' },
  { title: 'Tracker', path: '/tracker', copy: 'Record an outdoor run or walk with GPS and follow your route, distance, and pace.' },
  { title: 'Plan', path: '/plan', copy: 'See your upcoming workouts, the effort or pace to aim for, and when to rest.' },
  { title: 'History', path: '/history', copy: 'Revisit your saved activities, routes, and splits to see how your training is going.' },
] as const;

const tourKey = (ownerId: string) => `torto.firstTour.${ownerId}`;

export async function queueNewUserTour(ownerId: string) {
  if (await getItemAsync(tourKey(ownerId)) !== 'done') {
    await setItemAsync(tourKey(ownerId), 'pending');
  }
}

export function NewUserTour({ ownerId }: { ownerId: string }) {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [pending, setPending] = useState(false);
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const index = selectedStep ?? (pending && pathname === '/' ? 0 : null);

  useEffect(() => {
    let active = true;
    void getItemAsync(tourKey(ownerId)).then(value => {
      if (active) setPending(value === 'pending');
    }).catch(() => undefined);
    return () => { active = false; };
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

  const step = steps[index];
  const last = index === steps.length - 1;
  return (
    <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={() => finish('skipped')}>
      <View style={[styles.overlay, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + 88 }]}>
        <View style={styles.panel} accessibilityViewIsModal>
          <ScrollView bounces={false} contentContainerStyle={styles.content}>
            <AppText variant="meta" style={styles.eyebrow}>QUICK TOUR · {index + 1} OF {steps.length}</AppText>
            <AppText variant="title" accessibilityLiveRegion="polite">{step.title}</AppText>
            <AppText style={styles.copy}>{step.copy}</AppText>
            <View style={styles.sections}>
              {steps.map((item, position) => (
                <Pressable key={item.path} accessibilityRole="button" accessibilityState={{ selected: position === index }}
                  onPress={() => goTo(position)} style={[styles.section, position === index && styles.selectedSection]}>
                  <AppText style={[styles.sectionText, position === index && styles.selectedSectionText]}>{item.title}</AppText>
                </Pressable>
              ))}
            </View>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" onPress={() => finish('skipped')} style={styles.skip}>
                <AppText style={styles.actionText}>Skip tour</AppText>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => last ? finish('completed') : goTo(index + 1)} style={styles.next}>
                <AppText style={styles.nextText}>{last ? 'Done' : 'Next →'}</AppText>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: spacing.md, backgroundColor: 'rgba(7,14,10,0.26)' },
  panel: { width: '100%', maxWidth: 440, flexShrink: 1, borderRadius: 26, borderWidth: 1, borderColor: glass.edge, borderTopColor: glass.highlight, backgroundColor: 'rgba(22,38,27,0.90)', backgroundImage: glass.sheen, overflow: 'hidden' },
  content: { padding: spacing.md, gap: spacing.xs },
  eyebrow: { color: glass.accent },
  copy: { color: colors.mutedInk },
  sections: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xxs, marginTop: spacing.xs },
  section: { minHeight: 44, flexGrow: 1, paddingHorizontal: spacing.xs, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: 1, borderColor: glass.edge },
  selectedSection: { backgroundColor: glass.accent, borderColor: glass.accent },
  sectionText: { fontSize: 12, fontWeight: '700' },
  selectedSectionText: { color: '#172219' },
  actions: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center', justifyContent: 'space-between' },
  skip: { minHeight: 44, paddingHorizontal: spacing.xs, justifyContent: 'center' },
  next: { minHeight: 44, paddingHorizontal: spacing.lg, justifyContent: 'center', backgroundColor: glass.accent, borderRadius: 16 },
  actionText: { color: colors.mutedInk, fontWeight: '700' },
  nextText: { color: '#172219', fontWeight: '800' },
});
