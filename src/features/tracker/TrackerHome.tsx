import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useFocusEffect, type Href } from 'expo-router';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/design/components';
import { useTrackerHistory } from '@/features/tracker/useTrackerHistory';
import { usePlanAvailability } from '@/features/execution/usePlanAvailability';
import { PendingResearchCheckinCard } from '@/features/tracker/PendingResearchCheckinCard';
import { consumerStatusForPlanAvailability, presentPlanAvailability } from '@/features/execution/planAvailabilityPresentation';
import type { ResearchPlanWorkout } from '@/features/execution/researchPlanPresentation';
import { TrackerHomeView } from './TrackerHomeView';
import { useTrackerUnits } from './useTrackerUnits';
import { trackerColors as t } from './trackerTheme';
import { preparedCalendarWorkouts, selectCalendarDay } from './trainingDay';
import { recoverTracker, startTracker } from '@/application/workoutTracker';

function localDate(value: Date) { return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`; }
function weekStartDate(value: Date) { const start = new Date(value.getFullYear(), value.getMonth(), value.getDate()); const day = (start.getDay() + 6) % 7; start.setDate(start.getDate() - day); return start; }

export function TrackerHome() {
  const router = useRouter();
  const history = useTrackerHistory();
  const planAvailability = usePlanAvailability();
  const { reload: reloadPlanAvailability } = planAvailability;
  const hasFocused = useRef(false);
  const isFocused = useRef(false);
  const startingRef = useRef(false);
  const [mode, setMode] = useState<'run' | 'walk'>('run');
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const { units, status: unitStatus } = useTrackerUnits();

  const start = async () => {
    if (startingRef.current) return;
    startingRef.current = true;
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

  useFocusEffect(
    useCallback(() => {
      isFocused.current = true;
      // The availability hook already reads on mount; reload only on later focuses.
      if (hasFocused.current) void reloadPlanAvailability();
      hasFocused.current = true;
      return () => { isFocused.current = false; };
    }, [reloadPlanAvailability]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && isFocused.current) void reloadPlanAvailability();
    });
    return () => subscription.remove();
  }, [reloadPlanAvailability]);

  const today = new Date();
  const startDate = localDate(weekStartDate(today));
  const endDate = localDate(today);
  const thisWeek = history.items.filter(item => { const date = localDate(new Date(item.startedAtMs)); return date >= startDate && date <= endDate; });
  const gpsItems = thisWeek.filter(item => item.gps && item.distanceMeters !== null && Number.isFinite(item.distanceMeters) && item.distanceMeters >= 0);
  const gpsDistance = gpsItems.reduce((total, item) => total + (item.distanceMeters ?? 0), 0);
  const gpsActiveSeconds = gpsItems.reduce((total, item) => total + item.activeSeconds, 0);

  return <TrackerHomeView
    summary={{ distanceMeters: gpsDistance, averagePaceSecPerKm: gpsDistance > 0 && gpsActiveSeconds > 0 ? gpsActiveSeconds * 1000 / gpsDistance : null, runs: thisWeek.filter(item => item.mode === 'run').length, walks: thisWeek.filter(item => item.mode === 'walk').length, activeSeconds: thisWeek.reduce((total, item) => total + item.activeSeconds, 0) }}
    summaryStatus={history.status}
    units={units}
    mode={mode}
    onModeChange={(value) => { setMode(value); setStartError(null); }}
    onStart={() => { void start(); }}
    starting={starting}
    startError={startError}
    onHistory={() => router.push('/history' as Href)}
    onRetry={history.reload}
  >
    {unitStatus === 'unavailable' && <AppText style={styles.copy}>Unit preference could not be refreshed. Showing the current units.</AppText>}
    {history.status === 'ready' && history.pendingCheckins.map(item => <PendingResearchCheckinCard key={`${item.activityId}:${item.assignmentId}`} checkin={item} />)}
    {planAvailability.status === 'ready' && planAvailability.data && planAvailability.data.state !== 'active_approved' && <PlanNextStep availability={planAvailability.data} />}
    {planAvailability.status === 'unavailable' && <View style={styles.plan}><AppText style={styles.eyebrow}>TRAINING PLAN</AppText><AppText style={styles.copy}>Plan status could not be checked. Your GPS tracker is still available.</AppText><Action label="Try plan status again" onPress={() => { void planAvailability.reload(); }} /></View>}
  </TrackerHomeView>;
}

function PlanNextStep({ availability }: { availability: NonNullable<ReturnType<typeof usePlanAvailability>['data']> }) {
  const router = useRouter();
  const candidate = availability.preparedCandidate;
  // A saved calendar that is safe to open is its own next step: the runner can
  // look at today's workout in Plan. This is presentation only and never publishes,
  // activates, or alters the saved candidate.
  if (candidate && !candidate.healthHold.active) {
    const stale = candidate.staleAgainstCurrentProfile.changed;
    const day = selectCalendarDay(
      preparedCalendarWorkouts(candidate.payload),
      availability.previewContext.evaluationDate ?? localDate(new Date()),
    );
    return <View style={styles.plan}>
      <AppText style={styles.eyebrow}>YOUR TRAINING</AppText>
      <AppText style={styles.planTitle}>{day.kind === 'workout' ? 'Today’s workout' : 'No workout today'}</AppText>
      {stale && <AppText style={styles.copy}>Your saved calendar was prepared from earlier running information. Review it in Plan against where you are now.</AppText>}
      {day.kind === 'workout'
        ? day.workouts.map((workout) => <WorkoutDetails key={workout.id} workout={workout} />)
        : day.nextWorkout
          ? <View style={styles.nextWorkout}>
              <AppText style={styles.eyebrow}>NEXT WORKOUT</AppText>
              <AppText style={styles.nextWorkoutDate}>{formatWorkoutDate(day.nextWorkout.date)}</AppText>
              <WorkoutDetails workout={day.nextWorkout} />
            </View>
          : <AppText style={styles.copy}>No upcoming workouts in this calendar.</AppText>}
      <Action label="View full plan" onPress={() => router.push('/plan' as Href)} />
    </View>;
  }
  const status = consumerStatusForPlanAvailability(availability);
  const recovery = presentPlanAvailability(availability);
  return <View style={styles.plan}><AppText style={styles.eyebrow}>YOUR TRAINING</AppText><AppText style={styles.planTitle}>{status.title}</AppText><AppText style={styles.copy}>{status.message}</AppText><Action label={recovery.actionLabel ?? 'View plan'} onPress={() => router.push((recovery.actionPath ?? '/plan') as Href)} /></View>;
}

function formatWorkoutDate(date: string) { return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }); }

function WorkoutDetails({ workout }: { workout: ResearchPlanWorkout }) {
  const normalize = (value: string | undefined) => (value ?? '').trim().toLowerCase().replace(/running/g, 'run');
  const summary = normalize(workout.summary);
  const showSummary = summary !== '' && summary !== normalize(workout.title) && summary !== normalize(workout.category);
  return <View style={styles.workout}>
    <AppText style={styles.workoutTitle}>{workout.title}</AppText>
    {showSummary && <AppText style={styles.copy}>{workout.summary}</AppText>}
    <AppText style={styles.copy}>Target: {workout.target ?? '—'}</AppText>
    {workout.paceGuidance && <AppText style={styles.copy}>{workout.paceGuidance}</AppText>}
  </View>;
}

function Action({ label, onPress }: { label: string; onPress: () => void }) { return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.pressed]}><AppText style={styles.actionText}>{label} ↗</AppText></Pressable>; }

const styles = StyleSheet.create({ plan: { padding: 18, borderRadius: 20, gap: 8, backgroundColor: t.surface }, eyebrow: { color: t.muted, fontSize: 10, letterSpacing: 1.4, fontWeight: '700' }, planTitle: { color: t.text, fontSize: 20, fontWeight: '700' }, copy: { color: t.muted, fontSize: 13, lineHeight: 20 }, workout: { gap: 4, paddingTop: 4 }, workoutCategory: { color: t.muted, fontSize: 10, letterSpacing: 1.2, fontWeight: '700', textTransform: 'uppercase' }, workoutTitle: { color: t.text, fontSize: 17, fontWeight: '700' }, nextWorkout: { gap: 4, marginTop: 4, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.muted }, nextWorkoutDate: { color: t.text, fontSize: 13, fontWeight: '600' }, action: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 3 }, actionText: { color: t.accentSoft, fontSize: 14, fontWeight: '700' }, pressed: { opacity: .72 } });
