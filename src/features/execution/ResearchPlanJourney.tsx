import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/design/components';
import { colors } from '@/design/tokens';
import { localDateOnly } from './viewModel';
import type { ResearchPlanPresentation, ResearchPlanWorkout } from './researchPlanPresentation';
import { journeyWorkoutSummary } from './workoutPresentation';
import type { ExecutionState } from './viewModel';

const ROW_HEIGHT = 142;
const NODE_SIZE = 78;
const POSITIONS = [0.24, 0.67, 0.78, 0.43, 0.21, 0.60] as const;
const TITLE_SHADES = ['#F4F0DC', '#D8D2B6', '#FFFBEA'] as const;

type Props = {
  plan: Pick<ResearchPlanPresentation, 'goalLabel' | 'weeks'> & { workouts: readonly (ResearchPlanWorkout & { effortCue?: string })[] };
  selectedWeek: number;
  onWeekChange: (week: number) => void;
  leading?: ReactNode;
  footer?: ReactNode;
  primaryAction?: { label: string; onPress: () => void; disabled?: boolean };
  selectedWorkoutId?: string;
  states?: Readonly<Record<string, ExecutionState>>;
  onSelectWorkout?: (workout: ResearchPlanWorkout) => void;
  onOpenWorkout?: (workout: ResearchPlanWorkout) => void;
  onLogResult?: (workout: ResearchPlanWorkout) => void;
  recoveryMessage?: string;
};

/** A navigable route through authored workouts. Position and bends are decorative. */
export function ResearchPlanJourney({ plan, selectedWeek, onWeekChange, leading, footer, primaryAction, selectedWorkoutId, states, onSelectWorkout, onOpenWorkout, onLogResult, recoveryMessage }: Props) {
  const workouts = useMemo(() => [...plan.workouts].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), [plan.workouts]);
  const initial = workouts.find((item) => item.id === selectedWorkoutId) ?? workouts.find((item) => item.week === selectedWeek) ?? workouts[0];
  const [selectedId, setSelectedId] = useState(initial?.id ?? '');
  const [showSteps, setShowSteps] = useState(false);
  const [routeWidth, setRouteWidth] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const lastWeek = useRef(selectedWeek);
  const initialScroll = useRef(false);
  const chosen = workouts.find((item) => item.id === selectedId);
  const selected = chosen?.week === selectedWeek ? chosen : initial;
  const selectedIndex = workouts.findIndex((item) => item.id === selected?.id);
  const today = localDateOnly();
  const nextIndex = workouts.findIndex((item) => item.date >= today);
  const currentIndex = nextIndex;

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (mounted) setReduceMotion(value); });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; listener.remove(); };
  }, []);
  useEffect(() => {
    if (lastWeek.current === selectedWeek) return;
    lastWeek.current = selectedWeek;
    const destination = selected?.week === selectedWeek ? selected : workouts.find((item) => item.week === selectedWeek);
    if (destination) {
      const index = workouts.findIndex((item) => item.id === destination.id);
      scrollRef.current?.scrollTo({ y: index === 0 ? 0 : index * ROW_HEIGHT + 80, animated: !reduceMotion });
    }
  }, [reduceMotion, selected, selectedWeek, workouts]);

  useEffect(() => {
    if (initialScroll.current || routeWidth <= 0 || contentHeight <= 0 || selectedIndex < 0) return;
    initialScroll.current = true;
    scrollRef.current?.scrollTo({ y: selectedIndex === 0 ? 0 : selectedIndex * ROW_HEIGHT + 80, animated: false });
  }, [contentHeight, routeWidth, selectedIndex]);

  const select = (workout: ResearchPlanWorkout) => {
    setSelectedId(workout.id);
    setShowSteps(false);
    onSelectWorkout?.(workout);
    if (workout.week !== selectedWeek && !onSelectWorkout) onWeekChange(workout.week);
  };
  const jumpWeek = (week: number) => {
    const bounded = Math.max(1, Math.min(plan.weeks, week));
    if (bounded === selectedWeek) return;
    const first = workouts.find((item) => item.week === bounded);
    if (first) setSelectedId(first.id);
    setShowSteps(false);
    onWeekChange(bounded);
  };

  return <SafeAreaView edges={['left', 'right']} style={styles.screen}>
    <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} onContentSizeChange={(_, height) => setContentHeight(height)} showsVerticalScrollIndicator={false}>
      {leading}
      <View style={styles.intro}>
        <AppText style={styles.eyebrow}>{plan.goalLabel.toUpperCase()} · TRAINING JOURNEY</AppText>
        <AppText style={styles.heading}>Every run is a step forward.</AppText>
        <AppText style={styles.introText}>{plan.weeks} weeks · {workouts.length} planned workouts</AppText>
      </View>
      <View style={styles.weekBar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous week" accessibilityState={{ disabled: selectedWeek <= 1 }} disabled={selectedWeek <= 1} onPress={() => jumpWeek(selectedWeek - 1)} style={styles.weekButton}><AppText style={styles.weekArrow}>‹</AppText></Pressable>
        <View style={styles.weekCopy}><AppText style={styles.weekLabel}>SELECTED SECTION</AppText><AppText style={styles.weekTitle}>Week {selectedWeek} of {plan.weeks}</AppText></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Next week" accessibilityState={{ disabled: selectedWeek >= plan.weeks }} disabled={selectedWeek >= plan.weeks} onPress={() => jumpWeek(selectedWeek + 1)} style={styles.weekButton}><AppText style={styles.weekArrow}>›</AppText></Pressable>
      </View>
      <View style={[styles.map, { height: workouts.length * ROW_HEIGHT }]} onLayout={(event) => setRouteWidth(event.nativeEvent.layout.width)}>
        {routeWidth > 0 && workouts.slice(0, -1).map((workout, index) => {
          const x1 = centerX(index, routeWidth);
          const x2 = centerX(index + 1, routeWidth);
          const y1 = index * ROW_HEIGHT + 66;
          const y2 = (index + 1) * ROW_HEIGHT + 66;
          const length = Math.hypot(x2 - x1, y2 - y1);
          const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
          return <Fragment key={`${workout.id}-path`}>
            <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[styles.pathBed, { left: (x1 + x2 - length) / 2, top: (y1 + y2) / 2 - 46, width: length, transform: [{ rotate: `${angle}deg` }] }]} />
            {[0.2, 0.5, 0.8].map((fraction, stoneIndex) => {
              const stoneWidth = 94 + ((index + stoneIndex) % 3) * 6;
              const stoneHeight = 74 + ((index * 2 + stoneIndex) % 3) * 5;
              const stoneX = x1 + (x2 - x1) * fraction;
              const stoneY = y1 + (y2 - y1) * fraction;
              const tilt = ((index * 7 + stoneIndex * 5) % 15) - 7;
              return <View key={`${workout.id}-stone-${stoneIndex}`} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[styles.stone, {
                left: stoneX - stoneWidth / 2,
                top: stoneY - stoneHeight / 2,
                width: stoneWidth,
                height: stoneHeight,
                borderTopLeftRadius: 13 + ((index + stoneIndex) % 3) * 6,
                borderTopRightRadius: 24 + ((index + stoneIndex * 2) % 3) * 4,
                borderBottomLeftRadius: 23 + ((index * 2 + stoneIndex) % 3) * 5,
                borderBottomRightRadius: 14 + ((index + stoneIndex) % 4) * 5,
                transform: [{ rotate: `${tilt}deg` }],
              }]} />;
            })}
          </Fragment>;
        })}
        {workouts.map((workout, index) => {
          const active = selected?.id === workout.id;
          const next = currentIndex === index;
          const weekStart = index === 0 || workouts[index - 1]?.week !== workout.week;
          return <View key={workout.id} style={[styles.stopRow, { top: index * ROW_HEIGHT, left: routeWidth ? centerX(index, routeWidth) - 60 : 0 }]}>
            {weekStart && <AppText style={styles.sectionLabel}>WEEK {workout.week}</AppText>}
            <Pressable accessibilityRole="button" accessibilityLabel={`Workout stop ${index + 1} of ${workouts.length}: ${workout.title}, ${fullDate(workout.date)}, ${workout.target ?? 'target not specified'}${states?.[workout.id] ? `, ${statusLabel(states[workout.id])}` : ''}${next ? ', next scheduled workout' : ''}${active ? ', selected' : ''}`} accessibilityState={{ selected: active }} accessibilityHint="Shows this workout's details below the course" onPress={() => select(workout)} style={({ pressed }) => [styles.stop, states?.[workout.id] === 'completed' && styles.stopComplete, states?.[workout.id] === 'partial' && styles.stopPartial, states?.[workout.id] === 'skipped' && styles.stopSkipped, states?.[workout.id] === 'past_unresolved' && styles.stopReview, active && styles.stopSelected, next && !active && styles.stopNext, pressed && styles.stopPressed]}>
              <AppText style={[styles.stopNumber, active && styles.stopNumberSelected]}>{states?.[workout.id] === 'completed' ? '✓' : index + 1}</AppText>
            </Pressable>
            <AppText numberOfLines={2} style={[styles.stopName, { color: TITLE_SHADES[index % TITLE_SHADES.length] }]}>{workout.title}</AppText>
            {states?.[workout.id] && states[workout.id] !== 'future' && states[workout.id] !== 'scheduled' ? <AppText style={styles.nextTag}>{statusLabel(states[workout.id])}</AppText> : next && <AppText style={styles.nextTag}>NEXT RUN</AppText>}
          </View>;
        })}
      </View>
      {footer}
    </ScrollView>
    {selected && <View style={styles.detail}>
      {recoveryMessage && <AppText style={styles.recoveryMessage}>{recoveryMessage}</AppText>}
      <View style={styles.detailTop}><AppText style={styles.detailEyebrow}>STOP {selectedIndex + 1} OF {workouts.length} · {fullDate(selected.date)}</AppText><AppText style={styles.detailWeek}>WEEK {selected.week}</AppText></View>
      <AppText style={styles.detailTitle}>{selected.title}</AppText>
      {states?.[selected.id] && <AppText style={styles.detailStatus}>{statusLabel(states[selected.id])}</AppText>}
      <AppText style={styles.detailTarget}>{[selected.target, journeyWorkoutSummary(selected)].filter(Boolean).join(' · ')}</AppText>
      {selected.paceGuidance && <AppText style={styles.detailPace}>{selected.paceGuidance}</AppText>}
      {selected.effortCue && <AppText style={styles.detailPace}>Effort · {selected.effortCue}</AppText>}
      {onOpenWorkout && <Pressable accessibilityRole="button" accessibilityLabel={`Open ${selected.title} workout`} onPress={() => onOpenWorkout(selected)} style={[styles.detailAction, styles.primaryAction]}><AppText style={styles.detailActionText}>Open full workout ›</AppText></Pressable>}
      {onLogResult && <Pressable accessibilityRole="button" accessibilityLabel={`Log result for ${selected.title}`} onPress={() => onLogResult(selected)} style={styles.logAction}><AppText style={styles.logActionText}>Log result ›</AppText></Pressable>}
      {primaryAction && <Pressable accessibilityRole="button" accessibilityLabel={primaryAction.label} accessibilityState={{ disabled: primaryAction.disabled }} disabled={primaryAction.disabled} onPress={primaryAction.onPress} style={[styles.detailAction, styles.primaryAction, primaryAction.disabled && styles.disabledAction]}><AppText style={styles.detailActionText}>{primaryAction.label}</AppText></Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel={showSteps ? 'Hide workout steps' : 'Show workout steps'} accessibilityState={{ expanded: showSteps }} onPress={() => setShowSteps((value) => !value)} style={styles.detailAction}><AppText style={styles.detailActionText}>{showSteps ? 'Hide workout steps' : 'See workout steps'} {showSteps ? '⌃' : '⌄'}</AppText></Pressable>
      {showSteps && <ScrollView style={styles.steps} nestedScrollEnabled>{selected.timeline.map((section) => <View key={section.id} style={styles.stepSection}><AppText style={styles.stepHeading}>{section.title}</AppText>{section.rows.map((row) => <View key={row.id} style={styles.stepRow}><AppText style={styles.stepPrimary}>{row.primary}</AppText>{row.secondary && <AppText style={styles.stepSecondary}>{row.secondary}</AppText>}</View>)}</View>)}</ScrollView>}
    </View>}
  </SafeAreaView>;
}

function centerX(index: number, width: number): number { return width * (POSITIONS[index % POSITIONS.length] ?? 0.5); }
function fullDate(date: string): string { return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); }
function statusLabel(state: ExecutionState): string { return ({ scheduled: 'TODAY', completed: 'COMPLETED', partial: 'PARTIAL', skipped: 'SKIPPED', past_unresolved: 'CHECK-IN NEEDED', future: 'UPCOMING', unavailable: 'UNAVAILABLE' })[state]; }

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.canvas, flex: 1 },
  scroll: { paddingBottom: 24, paddingHorizontal: 20 },
  intro: { gap: 7, paddingTop: 24 }, eyebrow: { color: colors.butter, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  heading: { color: colors.ink, fontSize: 28, fontWeight: '800', lineHeight: 33 }, introText: { color: colors.mutedInk, fontSize: 14 },
  weekBar: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.butter, borderRadius: 18, borderWidth: 1, flexDirection: 'row', justifyContent: 'space-between', marginTop: 22, paddingHorizontal: 8, paddingVertical: 8 },
  weekButton: { alignItems: 'center', justifyContent: 'center', minHeight: 48, minWidth: 48 }, weekArrow: { color: colors.ink, fontSize: 28 }, weekCopy: { alignItems: 'center', gap: 3 }, weekLabel: { color: colors.mutedInk, fontSize: 10, letterSpacing: 1 }, weekTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  map: { marginTop: 20, minHeight: 1, height: ROW_HEIGHT, position: 'relative' },
  pathBed: { backgroundColor: '#789258', borderRadius: 48, height: 92, opacity: 0.55, position: 'absolute' },
  stone: { backgroundColor: '#C7D886', borderBottomColor: '#729158', borderBottomWidth: 5, borderColor: '#DCE7A8', borderWidth: 1, elevation: 2, position: 'absolute' },
  stopRow: { alignItems: 'center', position: 'absolute', width: 120 }, sectionLabel: { color: colors.butter, fontSize: 10, fontWeight: '700', letterSpacing: 1, minHeight: 17 },
  stop: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.butter, borderRadius: 40, borderWidth: 4, elevation: 6, height: NODE_SIZE, justifyContent: 'center', shadowColor: '#111612', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.3, shadowRadius: 0, width: NODE_SIZE },
  stopSelected: { backgroundColor: colors.butter, borderColor: colors.coral, borderWidth: 5, elevation: 10 }, stopNext: { borderColor: colors.coral }, stopPressed: { opacity: 0.75 },
  stopComplete: { backgroundColor: '#65735B', borderColor: '#B8C2B2' }, stopPartial: { backgroundColor: colors.butter }, stopSkipped: { backgroundColor: '#4A4F49', borderColor: '#B8C2B2' }, stopReview: { borderColor: colors.coral },
  stopNumber: { color: colors.ink, fontSize: 29, fontWeight: '800' }, stopNumberSelected: { color: '#202522' }, stopName: { backgroundColor: '#202722', borderRadius: 7, fontSize: 13, fontWeight: '700', lineHeight: 16, marginTop: 5, overflow: 'hidden', paddingHorizontal: 4, textAlign: 'center' }, nextTag: { color: colors.butter, fontSize: 9, fontWeight: '800', marginTop: 2 },
  detail: { backgroundColor: colors.surface, borderColor: colors.butter, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 2, elevation: 16, gap: 6, maxHeight: '55%', paddingBottom: 12, paddingHorizontal: 20, paddingTop: 15 },
  detailTop: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 6 }, detailEyebrow: { color: colors.butter, flex: 1, fontSize: 10, fontWeight: '700', letterSpacing: 0.7 }, detailWeek: { color: colors.mutedInk, fontSize: 10, fontWeight: '700' }, detailTitle: { color: colors.ink, fontSize: 22, fontWeight: '800' }, detailTarget: { color: colors.ink, fontSize: 14, lineHeight: 20 }, detailPace: { color: colors.mutedInk, fontSize: 13, lineHeight: 18 },
  detailAction: { alignItems: 'center', backgroundColor: colors.coral, borderRadius: 12, justifyContent: 'center', marginTop: 5, minHeight: 44 }, detailActionText: { color: '#202522', fontSize: 15, fontWeight: '800' },
  primaryAction: { backgroundColor: colors.butter }, disabledAction: { opacity: 0.5 },
  logAction: { alignItems: 'center', borderColor: colors.butter, borderRadius: 12, borderWidth: 1, justifyContent: 'center', minHeight: 44 }, logActionText: { color: colors.ink, fontSize: 15, fontWeight: '700' }, detailStatus: { color: colors.butter, fontSize: 11, fontWeight: '800' }, recoveryMessage: { color: colors.butter, fontSize: 13, fontWeight: '700' },
  steps: { borderTopColor: colors.divider, borderTopWidth: 1, marginTop: 6 }, stepSection: { gap: 5, paddingTop: 10 }, stepHeading: { color: colors.butter, fontSize: 13, fontWeight: '800' }, stepRow: { gap: 2 }, stepPrimary: { color: colors.ink, fontSize: 14, fontWeight: '700' }, stepSecondary: { color: colors.mutedInk, fontSize: 12, lineHeight: 17 },
});
