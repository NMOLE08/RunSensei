import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Modal, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { Text } from '@/design/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/design/components';

import { useFocusEffect } from 'expo-router';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import { localDateOnly } from './viewModel';
import { getJourneyWorkoutStatus, JOURNEY_WORKOUT_FILL, nextEligibleWorkoutId } from './journeyWorkoutStatus';
import type { ResearchPlanPresentation, ResearchPlanWorkout } from './researchPlanPresentation';
import { journeyWorkoutSummary } from './workoutPresentation';
import type { ExecutionState } from './viewModel';

import { WeekTrail, type TrailItem } from './WeekTrail';

type Props = {
  plan: Pick<ResearchPlanPresentation, 'goalLabel' | 'weeks'> & { workouts: readonly (ResearchPlanWorkout & { effortCue?: string })[] };
  selectedWeek: number;
  onWeekChange: (week: number) => void;
  leading?: ReactNode;
  startAtLeading?: boolean;
  onLeadingVisibilityChange?: (visible: boolean) => void;
  footer?: ReactNode;
  primaryAction?: { label: string; onPress: () => void; disabled?: boolean };
  selectedWorkoutId?: string;
  states?: Readonly<Record<string, ExecutionState>>;
  onSelectWorkout?: (workout: ResearchPlanWorkout) => void;
  onOpenWorkout?: (workout: ResearchPlanWorkout) => void;
  onLogResult?: (workout: ResearchPlanWorkout) => void;
  recoveryMessage?: string;
};

export function ResearchPlanJourney({ plan, selectedWeek, onWeekChange, leading, startAtLeading = false, onLeadingVisibilityChange, footer, primaryAction, selectedWorkoutId, states, onSelectWorkout, onOpenWorkout, onLogResult, recoveryMessage }: Props) {
  const coach = useSelectedCoach();
  const [focused, setFocused] = useState(false);
  const workouts = useMemo(() => [...plan.workouts].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), [plan.workouts]);
  const [showSteps, setShowSteps] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => {
      setFocused(false);
      setDetailOpen(false);
    };
  }, []));
  const [reduceMotion, setReduceMotion] = useState(true);
  const today = localDateOnly();
  const nextWorkoutId = nextEligibleWorkoutId(workouts, states, today);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (mounted) setReduceMotion(value); });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; listener.remove(); };
  }, []);

  const [tappedId, setTappedId] = useState<string>();
  const weekItems = workouts.filter(item => item.week === selectedWeek);
  const selected = weekItems.find(item => item.id === (detailOpen ? tappedId : selectedWorkoutId)) ?? weekItems[0];
  const statusFor = (item: ResearchPlanWorkout) => getJourneyWorkoutStatus({
    state: states?.[item.id], date: item.date, today, isNext: item.id === nextWorkoutId,
  });
  const selectedStatus = selected && statusFor(selected);
  const selectedIndex = selected ? weekItems.indexOf(selected) : -1;
  const selectedIsLocked = selectedStatus?.fill === JOURNEY_WORKOUT_FILL.pending;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const leadingHeight = useRef(0);
  const offset = useRef(0);
  const [leadingVisible, setLeadingVisible] = useState(true);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [selectedWeek, startAtLeading]);
  useEffect(() => {
    onLeadingVisibilityChange?.(focused && leadingVisible && !detailOpen);
  }, [focused, leadingVisible, detailOpen, onLeadingVisibilityChange]);

  const items: TrailItem[] = weekItems.map((item, index) => {
    const status = statusFor(item);
    const locked = status.fill === JOURNEY_WORKOUT_FILL.pending;
    return {
      id: item.id, date: item.date, title: item.title, target: item.target,
      status: status.label, done: status.checkmark, locked,
      next: nextWorkoutId === item.id, selected: selected?.id === item.id,
      accessibilityLabel: [
        `Week ${selectedWeek}, session ${index + 1}`, fullDate(item.date),
        item.title, locked ? 'Locked' : item.target, status.label,
      ].filter(Boolean).join(', '),
      onPress: () => {
        setTappedId(item.id);
        setShowSteps(false);
        setDetailOpen(true);
        if (!locked) onSelectWorkout?.(item);
      },
    };
  });

  return <SafeAreaView edges={['left', 'right']} style={styles.screen}>
    <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} scrollEventThrottle={32}
      onScroll={event => {
        offset.current = event.nativeEvent.contentOffset.y;
        setLeadingVisible(offset.current < leadingHeight.current);
      }}>
      {leading && <View style={!states && styles.preview} onLayout={event => {
        leadingHeight.current = event.nativeEvent.layout.height;
        setLeadingVisible(offset.current < leadingHeight.current);
      }}>{leading}</View>}
      {primaryAction && <Pressable accessibilityRole="button" disabled={primaryAction.disabled}
        onPress={primaryAction.onPress} style={[styles.detailAction, styles.primaryAction, primaryAction.disabled && styles.disabledAction]}>
        <Text style={[styles.detailActionText, styles.primaryActionText]}>{primaryAction.label}</Text>
      </Pressable>}
      <WeekTrail items={items} week={selectedWeek} weeks={plan.weeks} goal={plan.goalLabel} onWeekChange={onWeekChange} />
      {footer && <View style={styles.preview}>{footer}</View>}
    </ScrollView>

    {selected && <Modal visible={detailOpen} transparent animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={() => setDetailOpen(false)}>
      <View style={styles.sheet}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close workout card" onPress={() => setDetailOpen(false)} style={styles.backdrop} />
        <View accessibilityViewIsModal style={styles.detail}>
          <View style={styles.detailTop}><AppText style={styles.detailWeek}>WEEK {selected.week} · SESSION {selectedIndex + 1}</AppText><Pressable accessibilityRole="button" accessibilityLabel="Close workout card" onPress={() => setDetailOpen(false)} style={styles.close}><AppText style={styles.closeText}>×</AppText></Pressable></View>
          <ScrollView contentContainerStyle={styles.detailContent} showsVerticalScrollIndicator={false}>
      {selectedIsLocked ? <View style={styles.lockedSheet}>
        <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { filter: [{ blur: 8 }] }]}>
          <View style={styles.lockedGeometry}>
            <View style={[styles.lockedBar, { width: '42%', height: 12 }]} />
            <View style={[styles.lockedBar, { width: '72%', height: 22 }]} />
            <View style={[styles.lockedBar, { width: '88%', height: 14 }]} />
            <View style={[styles.lockedBar, { width: '64%', height: 14 }]} />
            <View style={[styles.lockedBar, { width: '100%', height: 44, marginTop: 8 }]} />
          </View>
        </View>
        <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.lockedOverlay]} />
        <View style={styles.lockedForeground}>
          {coach && <View pointerEvents="none" style={styles.coach}><CoachRiveAnimation key={selected.id} coach={coach} kind="headShake" active={detailOpen && focused} /></View>}
          <AppText style={styles.lockedLabel}>Workout details open when this is your next session</AppText>
        </View>
      </View> : <>
      {recoveryMessage && <AppText style={styles.recoveryMessage}>{recoveryMessage}</AppText>}
      <AppText style={styles.detailEyebrow}>{fullDate(selected.date)}</AppText>
      <View style={styles.workoutHero}>
        <View style={styles.workoutCopy}><AppText style={styles.detailTitle}>{selected.title}</AppText><AppText style={styles.heroTarget}>{selected.target ?? journeyWorkoutSummary(selected)}</AppText></View>
        {coach && <View pointerEvents="none" style={styles.coach}><CoachRiveAnimation key={selected.id} coach={coach} kind="waiting" active={detailOpen && focused} /></View>}
      </View>
      {selectedStatus?.saved && selectedStatus.label && <AppText style={[styles.detailStatus, { color: selectedStatus.checkmark ? '#236646' : '#A8410B' }]}>{selectedStatus.label}</AppText>}
      {journeyWorkoutSummary(selected) && journeyWorkoutSummary(selected) !== selected.target && <AppText style={styles.detailTarget}>{journeyWorkoutSummary(selected)}</AppText>}
      {selected.paceGuidance && <AppText style={styles.detailPace}>{selected.paceGuidance}</AppText>}
      {selected.effortCue && <AppText style={styles.detailPace}>Effort · {selected.effortCue}</AppText>}
      {onOpenWorkout && <Pressable accessibilityRole="button" accessibilityLabel={`Open ${selected.title} workout`} onPress={() => { setDetailOpen(false); onOpenWorkout(selected); }} style={[styles.detailAction, styles.primaryAction]}><AppText style={[styles.detailActionText, styles.primaryActionText]}>Open workout ›</AppText></Pressable>}
      {onLogResult && <Pressable accessibilityRole="button" accessibilityLabel={`Log result for ${selected.title}`} onPress={() => { setDetailOpen(false); onLogResult(selected); }} style={styles.logAction}><AppText style={styles.logActionText}>Log result ›</AppText></Pressable>}
      {primaryAction && <Pressable accessibilityRole="button" accessibilityLabel={primaryAction.label} accessibilityState={{ disabled: primaryAction.disabled }} disabled={primaryAction.disabled} onPress={primaryAction.onPress} style={[styles.detailAction, styles.primaryAction, primaryAction.disabled && styles.disabledAction]}><AppText style={[styles.detailActionText, styles.primaryActionText]}>{primaryAction.label}</AppText></Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel={showSteps ? 'Hide workout steps' : 'Show workout steps'} accessibilityState={{ expanded: showSteps }} onPress={() => setShowSteps((value) => !value)} style={styles.detailAction}><AppText style={styles.detailActionText}>{showSteps ? 'Hide workout steps' : 'See workout steps'} {showSteps ? '⌃' : '⌄'}</AppText></Pressable>
      {showSteps && <View style={styles.steps}>{selected.timeline.map((section) => <View key={section.id} style={styles.stepSection}><AppText style={styles.stepHeading}>{section.title}</AppText>{section.rows.map((row) => <View key={row.id} style={styles.stepRow}><AppText style={styles.stepPrimary}>{row.primary}</AppText>{row.secondary && <AppText style={styles.stepSecondary}>{row.secondary}</AppText>}</View>)}</View>)}</View>}
      </>}
          </ScrollView>
        </View>
      </View>
    </Modal>}
  </SafeAreaView>;
}

function fullDate(date: string): string { return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); }

const styles = StyleSheet.create({
  screen: { backgroundColor: '#FCFAF6', flex: 1 },
  scroll: { paddingBottom: 32, paddingHorizontal: 16, paddingTop: 8, gap: 12 },
  preview: { backgroundColor: '#263426', borderRadius: 22, gap: 12 },
  sheet: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(36,31,27,0.46)' },
  backdrop: { flex: 1 },
  close: { alignItems: 'center', justifyContent: 'center', minHeight: 48, minWidth: 48 },
  closeText: { color: '#685E56', fontSize: 30 },
  detail: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '78%', paddingHorizontal: 24, paddingTop: 8 },
  workoutHero: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  workoutCopy: { flex: 1, gap: 12 },
  coach: { width: 100, height: 144 },
  heroTarget: { color: '#241F1B', fontSize: 24, lineHeight: 30, fontWeight: '600', fontVariant: ['tabular-nums'] },
  detailContent: { gap: 12, paddingBottom: 36 },
  lockedSheet: { minHeight: 230, justifyContent: 'center', position: 'relative', backgroundColor: '#F6F2ED', borderRadius: 16, overflow: 'hidden' },
  lockedGeometry: { gap: 14, padding: 20, opacity: 0.45 },
  lockedBar: { backgroundColor: '#685E56', borderRadius: 6 },
  lockedOverlay: { backgroundColor: 'rgba(255,248,238,0.82)' },
  lockedForeground: { alignItems: 'center', gap: 12, paddingHorizontal: 24, paddingVertical: 16 },
  lockedLabel: { color: '#241F1B', fontSize: 14, fontWeight: '700', lineHeight: 20, textAlign: 'center' },
  detailTop: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 6 }, detailEyebrow: { color: '#B94108', flex: 1, fontSize: 10, fontWeight: '700', letterSpacing: 0.7 }, detailWeek: { color: '#685E56', fontSize: 10, fontWeight: '700' }, detailTitle: { color: '#241F1B', fontSize: 30, lineHeight: 36, letterSpacing: -0.8, fontWeight: '800' }, detailTarget: { color: '#241F1B', fontSize: 14, lineHeight: 20 }, detailPace: { color: '#685E56', fontSize: 13, lineHeight: 18 },
  detailAction: { alignItems: 'center', backgroundColor: '#F6F2ED', borderRadius: 16, justifyContent: 'center', marginTop: 5, minHeight: 44 }, detailActionText: { color: '#241F1B', fontSize: 15, fontWeight: '800' },
  primaryAction: { backgroundColor: '#B94108' }, primaryActionText: { color: '#FFFFFF' }, disabledAction: { opacity: 0.5 },
  logAction: { alignItems: 'center', borderColor: '#B94108', borderRadius: 12, borderWidth: 1, justifyContent: 'center', minHeight: 44 }, logActionText: { color: '#241F1B', fontSize: 15, fontWeight: '700' }, detailStatus: { color: '#241F1B', fontSize: 11, fontWeight: '800' }, recoveryMessage: { color: '#B94108', fontSize: 13, fontWeight: '700' },
  steps: { borderTopColor: '#E8E2DC', borderTopWidth: 1, marginTop: 6 }, stepSection: { gap: 5, paddingTop: 10 }, stepHeading: { color: '#B94108', fontSize: 13, fontWeight: '800' }, stepRow: { gap: 2 }, stepPrimary: { color: '#241F1B', fontSize: 14, fontWeight: '700' }, stepSecondary: { color: '#685E56', fontSize: 12, lineHeight: 17 },
});
