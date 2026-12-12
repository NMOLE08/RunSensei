import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Image, Modal, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/design/components';
import { colors, glass, journey } from '@/design/tokens';
import { useFocusEffect } from 'expo-router';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import { localDateOnly } from './viewModel';
import { getJourneyWorkoutStatus, JOURNEY_WORKOUT_FILL, nextEligibleWorkoutId } from './journeyWorkoutStatus';
import type { ResearchPlanPresentation, ResearchPlanWorkout } from './researchPlanPresentation';
import { journeyWorkoutSummary } from './workoutPresentation';
import type { ExecutionState } from './viewModel';

const ROW_HEIGHT = 176;
const NODE_SIZE = 64;
const NODE_CENTER_Y = 74;
const WEEK_HEADER_SPACE = 84;
const WEEK_HEADER_OFFSET = 130;
const FLOATING_WEEK_IDLE_MS = 1500;
const LANDING_WIDTH = 136;
const LANDING_HEIGHT = 120;
const POSITIONS = [0.24, 0.67, 0.78, 0.43, 0.21, 0.60] as const;
const LANDINGS = [
  require('../../../assets/images/journey/landing-1.png'),
  require('../../../assets/images/journey/landing-2.png'),
  require('../../../assets/images/journey/landing-3.png'),
] as const;
const LINKS = [
  require('../../../assets/images/journey/link-1.png'),
  require('../../../assets/images/journey/link-2.png'),
  require('../../../assets/images/journey/link-3.png'),
] as const;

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

/** A navigable route through authored workouts. Position and bends are decorative. */
export function ResearchPlanJourney({ plan, selectedWeek, onWeekChange, leading, startAtLeading = false, onLeadingVisibilityChange, footer, primaryAction, selectedWorkoutId, states, onSelectWorkout, onOpenWorkout, onLogResult, recoveryMessage }: Props) {
  const coach = useSelectedCoach();
  const [focused, setFocused] = useState(false);
  const workouts = useMemo(() => [...plan.workouts].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), [plan.workouts]);
  const stops = useMemo(() => {
    const layout: { workout: (typeof workouts)[number]; startsWeek: boolean; session: number; y: number }[] = [];
    let weekCount = 0;
    let weekStartIndex = 0;
    for (const [index, workout] of workouts.entries()) {
      const startsWeek = index === 0 || workouts[index - 1].week !== workout.week;
      if (startsWeek) {
        weekCount += 1;
        weekStartIndex = index;
      }
      layout.push({
        workout,
        startsWeek,
        session: index - weekStartIndex + 1,
        y: index * ROW_HEIGHT + NODE_CENTER_Y + weekCount * WEEK_HEADER_SPACE,
      });
    }
    return layout;
  }, [workouts]);
  const initial = workouts.find((item) => item.id === selectedWorkoutId) ?? workouts.find((item) => item.week === selectedWeek) ?? workouts[0];
  const [selectedId, setSelectedId] = useState(initial?.id ?? '');
  const [showSteps, setShowSteps] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [floatingWeek, setFloatingWeek] = useState<number | null>(null);
  const floatingWeekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => {
      if (floatingWeekTimer.current !== null) clearTimeout(floatingWeekTimer.current);
      setFloatingWeek(null);
      setFocused(false);
      setDetailOpen(false);
    };
  }, []));
  const [routeWidth, setRouteWidth] = useState(0);
  const [mapTop, setMapTop] = useState<number | null>(null);
  const [contentHeight, setContentHeight] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const leadingHeight = useRef(0);
  const scrollOffset = useRef(0);
  const reportedLeadingVisibility = useRef<boolean | null>(null);
  const lastWeek = useRef(selectedWeek);
  useEffect(() => { onLeadingVisibilityChange?.(!detailOpen && scrollOffset.current < leadingHeight.current); }, [detailOpen, onLeadingVisibilityChange]);
  const initialScroll = useRef(false);
  useEffect(() => {
    if (startAtLeading) {
      initialScroll.current = true;
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [startAtLeading]);
  const chosen = workouts.find((item) => item.id === selectedId);
  const selected = detailOpen ? (chosen ?? initial) : (chosen?.week === selectedWeek ? chosen : initial);
  const selectedIndex = workouts.findIndex((item) => item.id === selected?.id);
  const today = localDateOnly();
  const nextWorkoutId = nextEligibleWorkoutId(workouts, states, today);
  const selectedStatus = selected ? getJourneyWorkoutStatus({ state: states?.[selected.id], date: selected.date, today, isNext: nextWorkoutId === selected.id }) : null;
  const selectedIsLocked = selectedStatus?.fill === JOURNEY_WORKOUT_FILL.pending;

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (mounted) setReduceMotion(value); });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; listener.remove(); };
  }, []);
  useEffect(() => {
    if (lastWeek.current === selectedWeek || mapTop === null) return;
    lastWeek.current = selectedWeek;
    if (startAtLeading) return;
    const destination = stops.find(({ workout }) => workout.week === selectedWeek);
    if (destination) {
      const y = destination === stops[0] ? 0 : mapTop + destination.y - WEEK_HEADER_OFFSET;
      scrollRef.current?.scrollTo({ y, animated: !reduceMotion });
    }
  }, [mapTop, reduceMotion, selectedWeek, startAtLeading, stops]);

  useEffect(() => {
    const stop = stops[selectedIndex];
    if (initialScroll.current || mapTop === null || routeWidth <= 0 || contentHeight <= 0 || !stop) return;
    initialScroll.current = true;
    const y = selectedIndex === 0 ? 0 : mapTop + stop.y - (stop.startsWeek ? WEEK_HEADER_OFFSET : 80);
    scrollRef.current?.scrollTo({ y, animated: false });
  }, [contentHeight, mapTop, routeWidth, selectedIndex, stops]);

  const reportLeadingVisibility = () => {
    const visible = !detailOpen && scrollOffset.current < leadingHeight.current;
    if (visible !== reportedLeadingVisibility.current) {
      reportedLeadingVisibility.current = visible;
      onLeadingVisibilityChange?.(visible);
    }
  };

  const select = (workout: ResearchPlanWorkout, locked: boolean) => {
    setSelectedId(workout.id);
    setDetailOpen(true);
    setShowSteps(false);
    if (locked) return;
    onSelectWorkout?.(workout);
    if (workout.week !== selectedWeek && !onSelectWorkout) onWeekChange(workout.week);
  };
  const jumpWeek = (week: number) => {
    const bounded = Math.max(1, Math.min(plan.weeks, week));
    if (bounded === selectedWeek) {
      const destination = stops.find(({ workout }) => workout.week === bounded);
      if (destination && mapTop !== null) {
        const y = destination === stops[0] ? 0 : mapTop + destination.y - WEEK_HEADER_OFFSET;
        scrollRef.current?.scrollTo({ y, animated: !reduceMotion });
      }
      return;
    }
    const first = workouts.find((item) => item.week === bounded);
    if (first) setSelectedId(first.id);
    setShowSteps(false);
    onWeekChange(bounded);
  };

  const updateFloatingWeek = (offset: number) => {
    if (floatingWeekTimer.current !== null) clearTimeout(floatingWeekTimer.current);
    if (mapTop === null || offset < mapTop - 20 || !stops.length) {
      if (floatingWeek !== null) setFloatingWeek(null);
      return;
    }
    const visibleStop = stops.findLast((stop) => stop.startsWeek && mapTop + stop.y - WEEK_HEADER_OFFSET <= offset + 100);
    const week = (visibleStop ?? stops[0]).workout.week;
    if (week !== floatingWeek) setFloatingWeek(week);
    floatingWeekTimer.current = setTimeout(() => setFloatingWeek(null), FLOATING_WEEK_IDLE_MS);
  };

  const renderWeekBar = (week: number, floating: boolean) => (
    <View style={[styles.weekBar, floating && styles.floatingWeekBar]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Previous week" accessibilityState={{ disabled: week <= 1 }} disabled={week <= 1} onPress={() => jumpWeek(week - 1)} style={styles.weekButton}><AppText style={styles.weekArrow}>‹</AppText></Pressable>
      <View style={styles.weekCopy}><AppText style={styles.weekTitle}>Week {week} of {plan.weeks}</AppText></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Next week" accessibilityState={{ disabled: week >= plan.weeks }} disabled={week >= plan.weeks} onPress={() => jumpWeek(week + 1)} style={styles.weekButton}><AppText style={styles.weekArrow}>›</AppText></Pressable>
    </View>
  );

  return <SafeAreaView edges={['left', 'right']} style={styles.screen}>
    <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} onContentSizeChange={(_, height) => setContentHeight(height)} showsVerticalScrollIndicator={false} scrollEventThrottle={16} onScroll={(event) => {
      const offset = event.nativeEvent.contentOffset.y;
      if (offset !== scrollOffset.current) updateFloatingWeek(offset);
      scrollOffset.current = offset;
      reportLeadingVisibility();
    }}>
      {leading && <View onLayout={(event) => {
        leadingHeight.current = event.nativeEvent.layout.height;
        reportLeadingVisibility();
      }}>{leading}</View>}
      <View style={styles.intro}>
        <AppText style={styles.eyebrow}>{plan.goalLabel.toUpperCase()} · TRAINING JOURNEY</AppText>
        <AppText style={styles.heading}>One run at a time.</AppText>
        <AppText style={styles.introText}>{plan.weeks} weeks · {workouts.length} planned workouts</AppText>
      </View>
      {primaryAction && <Pressable accessibilityRole="button" accessibilityLabel={primaryAction.label} accessibilityState={{ disabled: primaryAction.disabled }} disabled={primaryAction.disabled} onPress={primaryAction.onPress} style={[styles.detailAction, styles.primaryAction, primaryAction.disabled && styles.disabledAction]}><AppText style={[styles.detailActionText, styles.primaryActionText]}>{primaryAction.label}</AppText></Pressable>}
      {renderWeekBar(selectedWeek, false)}
      <View style={[styles.map, { height: stops.length ? stops[stops.length - 1].y + 120 : 1 }]} onLayout={({ nativeEvent: { layout } }) => {
        setRouteWidth(layout.width);
        setMapTop(layout.y);
      }}>
        {routeWidth > 0 && stops.slice(0, -1).map(({ workout, y: y1 }, index) => {
          const next = stops[index + 1];
          if (next.startsWeek) return null;
          const x1 = centerX(index, routeWidth);
          const x2 = centerX(index + 1, routeWidth);
          const y2 = next.y;
          const length = Math.hypot(x2 - x1, y2 - y1);
          const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
          const gap = length - LANDING_WIDTH + 18;
          const split = gap > 55;
          return <View key={`${workout.id}-paving`} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[styles.linkGroup, { left: (x1 + x2 - length) / 2, top: (y1 + y2) / 2 - 56, width: length, transform: [{ rotate: `${angle}deg` }] }]}>
            <Image source={LINKS[index % LINKS.length]} resizeMode="stretch" style={{ position: 'absolute', left: LANDING_WIDTH / 2 - 12, top: split ? 0 : 4, width: gap, height: split ? 60 : 104 }} />
            {split && <Image source={LINKS[(index + 1) % LINKS.length]} resizeMode="stretch" style={{ position: 'absolute', left: LANDING_WIDTH / 2 - 10, top: 51, width: gap - 4, height: 60 }} />}
          </View>;
        })}
        {routeWidth > 0 && stops.map(({ workout, y }, index) => <Image key={`${workout.id}-landing`} source={LANDINGS[index % LANDINGS.length]} resizeMode="stretch" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[styles.landing, { left: centerX(index, routeWidth) - LANDING_WIDTH / 2, top: y - LANDING_HEIGHT / 2, transform: [{ rotate: `${((index * 7) % 9) - 4}deg` }] }]} />)}
        {stops.map(({ workout, startsWeek, session, y }, index) => {
          const active = selected?.id === workout.id;
          const isNext = nextWorkoutId === workout.id;
          const status = getJourneyWorkoutStatus({ state: states?.[workout.id], date: workout.date, today, isNext });
          const label = `Session ${session}`;
          const markerLocked = status.fill === JOURNEY_WORKOUT_FILL.pending;
          return <View key={workout.id} style={StyleSheet.absoluteFill} pointerEvents="box-none">
            {startsWeek && <View style={[styles.weekHeading, { top: y - WEEK_HEADER_OFFSET }]}>
              <View style={styles.weekRule} />
              <AppText accessibilityRole="header" style={styles.weekTitle}>Week {workout.week}</AppText>
              <View style={styles.weekRule} />
            </View>}
            <View style={[styles.stopRow, { top: y - NODE_SIZE / 2, left: routeWidth ? centerX(index, routeWidth) - 64 : 0 }]}>
              <AppText style={styles.sessionLabel}>{label}</AppText>
              <Pressable accessibilityRole="button" accessibilityLabel={markerLocked ? `Week ${workout.week}, ${label}, ${status.label ?? 'Locked'}` : `Week ${workout.week}, ${label}: ${workout.title}, ${fullDate(workout.date)}, ${workout.target ?? 'target not specified'}${status.label ? `, ${status.label}` : ''}${isNext ? ', next scheduled workout' : ''}`} accessibilityState={{ selected: active }} accessibilityHint="Opens this workout card" onPress={() => select(workout, markerLocked)} style={({ pressed }) => [styles.stop, status.fill !== null && { backgroundColor: status.fill, borderColor: status.fill }, active && styles.stopSelected, pressed && styles.stopPressed]}>
                <AppText style={[styles.stopNumber, status.darkMarker && styles.stopNumberDark]}>{status.checkmark ? '✓' : index + 1}</AppText>
              </Pressable>
              <AppText numberOfLines={2} style={styles.stopName}>{workout.title}</AppText>
              {status.label && <AppText style={[styles.nextTag, status.fill !== null && { color: status.fill }]}>{status.label}</AppText>}
            </View>
          </View>;
        })}
      </View>
      {footer}
    </ScrollView>
    {floatingWeek !== null && !detailOpen && renderWeekBar(floatingWeek, true)}
    {selected && <Modal visible={detailOpen} transparent animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={() => setDetailOpen(false)}>
      <View style={styles.sheet}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close workout card" onPress={() => setDetailOpen(false)} style={styles.backdrop} />
        <View accessibilityViewIsModal style={styles.detail}>
          <View style={styles.detailTop}><AppText style={styles.detailWeek}>WEEK {selected.week} · SESSION {stops[selectedIndex]?.session}</AppText><Pressable accessibilityRole="button" accessibilityLabel="Close workout card" onPress={() => setDetailOpen(false)} style={styles.close}><AppText style={styles.closeText}>×</AppText></Pressable></View>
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
      {selectedStatus?.saved && selectedStatus.label && <AppText style={[styles.detailStatus, selectedStatus.fill !== null && { color: selectedStatus.fill }]}>{selectedStatus.label}</AppText>}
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

function centerX(index: number, width: number): number { return Math.max(Math.min(70, width / 2), Math.min(width - 70, width * (POSITIONS[index % POSITIONS.length] ?? 0.5))); }
function fullDate(date: string): string { return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); }

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.canvas, backgroundImage: glass.gradient, flex: 1 },
  scroll: { paddingBottom: 24, paddingHorizontal: journey.horizontalInset },
  intro: { gap: 7, paddingTop: 24 }, eyebrow: { color: colors.butter, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  heading: { color: colors.ink, fontSize: 28, fontWeight: '800', lineHeight: 33 }, introText: { color: colors.mutedInk, fontSize: 14 },
  weekBar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingHorizontal: 8, paddingVertical: 4 },
  floatingWeekBar: { backgroundColor: colors.surface, borderRadius: 28, elevation: 5, left: 28, marginTop: 0, position: 'absolute', right: 28, top: 12, zIndex: 1 },
  weekButton: { alignItems: 'center', justifyContent: 'center', minHeight: 48, minWidth: 48 }, weekArrow: { color: colors.ink, fontSize: 28 }, weekCopy: { alignItems: 'center' }, weekTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  map: { marginTop: 20, minHeight: 1, position: 'relative' },
  linkGroup: { height: 112, position: 'absolute' }, landing: { height: LANDING_HEIGHT, position: 'absolute', width: LANDING_WIDTH },
  weekHeading: { alignItems: 'center', flexDirection: 'row', gap: 12, left: 0, position: 'absolute', right: 0 },
  weekRule: { backgroundColor: colors.mutedInk, flex: 1, height: StyleSheet.hairlineWidth },
  stopRow: { alignItems: 'center', position: 'absolute', width: 128 },
  sessionLabel: { backgroundColor: colors.surface, borderRadius: 7, bottom: '100%', color: colors.ink, fontSize: 11, fontWeight: '700', marginBottom: 4, paddingHorizontal: 5, position: 'absolute', textAlign: 'center' },
  stop: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.butter, borderRadius: 40, borderWidth: 4, elevation: 6, height: NODE_SIZE, justifyContent: 'center', shadowColor: '#111612', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.3, shadowRadius: 0, width: NODE_SIZE },
  stopSelected: { borderColor: colors.ink, borderWidth: 5, elevation: 10 }, stopPressed: { opacity: 0.75 },
  stopNumber: { color: colors.ink, fontSize: 29, fontWeight: '800' }, stopNumberDark: { color: colors.onAccent }, stopName: { backgroundColor: colors.surface, borderRadius: 7, color: colors.ink, fontSize: 13, fontWeight: '700', lineHeight: 16, marginTop: 5, overflow: 'hidden', paddingHorizontal: 4, textAlign: 'center' }, nextTag: { backgroundColor: colors.surface, borderRadius: 4, color: colors.mutedInk, fontSize: 9, fontWeight: '800', marginTop: 2, overflow: 'hidden', paddingHorizontal: 4 },
  sheet: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  backdrop: { flex: 1 },
  close: { alignItems: 'center', justifyContent: 'center', minHeight: 48, minWidth: 48 },
  closeText: { color: colors.mutedInk, fontSize: 30 },
  detail: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '78%', paddingHorizontal: 24, paddingTop: 8 },
  workoutHero: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  workoutCopy: { flex: 1, gap: 12 },
  coach: { width: 100, height: 144 },
  heroTarget: { color: colors.ink, fontSize: 24, lineHeight: 30, fontWeight: '600', fontVariant: ['tabular-nums'] },
  detailContent: { gap: 12, paddingBottom: 36 },
  lockedSheet: { minHeight: 230, justifyContent: 'center', position: 'relative', backgroundColor: colors.canvasRaised, borderRadius: 16, overflow: 'hidden' },
  lockedGeometry: { gap: 14, padding: 20, opacity: 0.45 },
  lockedBar: { backgroundColor: colors.mutedInk, borderRadius: 6 },
  lockedOverlay: { backgroundColor: 'rgba(32,39,31,0.45)' },
  lockedForeground: { alignItems: 'center', gap: 12, paddingHorizontal: 24, paddingVertical: 16 },
  lockedLabel: { color: colors.ink, fontSize: 14, fontWeight: '700', lineHeight: 20, textAlign: 'center' },
  detailTop: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 6 }, detailEyebrow: { color: colors.butter, flex: 1, fontSize: 10, fontWeight: '700', letterSpacing: 0.7 }, detailWeek: { color: colors.mutedInk, fontSize: 10, fontWeight: '700' }, detailTitle: { color: colors.ink, fontSize: 30, lineHeight: 36, letterSpacing: -0.8, fontWeight: '800' }, detailTarget: { color: colors.ink, fontSize: 14, lineHeight: 20 }, detailPace: { color: colors.mutedInk, fontSize: 13, lineHeight: 18 },
  detailAction: { alignItems: 'center', backgroundColor: colors.canvasRaised, borderRadius: 16, justifyContent: 'center', marginTop: 5, minHeight: 44 }, detailActionText: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  primaryAction: { backgroundColor: colors.butter }, primaryActionText: { color: colors.onAccent }, disabledAction: { opacity: 0.5 },
  logAction: { alignItems: 'center', borderColor: colors.butter, borderRadius: 12, borderWidth: 1, justifyContent: 'center', minHeight: 44 }, logActionText: { color: colors.ink, fontSize: 15, fontWeight: '700' }, detailStatus: { color: colors.ink, fontSize: 11, fontWeight: '800' }, recoveryMessage: { color: colors.butter, fontSize: 13, fontWeight: '700' },
  steps: { borderTopColor: colors.divider, borderTopWidth: 1, marginTop: 6 }, stepSection: { gap: 5, paddingTop: 10 }, stepHeading: { color: colors.butter, fontSize: 13, fontWeight: '800' }, stepRow: { gap: 2 }, stepPrimary: { color: colors.ink, fontSize: 14, fontWeight: '700' }, stepSecondary: { color: colors.mutedInk, fontSize: 12, lineHeight: 17 },
});
