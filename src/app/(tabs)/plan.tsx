import { Link, router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { AppText, Button, Screen } from '@/design/components';
import { addCalendarDays } from '@/domain/calendar/operations';
import { isDateOnly, type DateOnly } from '@/domain/calendar/dateOnly';
import { journey, spacing } from '@/design/tokens';
import { useActivePlan } from '@/features/execution/useActivePlan';
import { assignmentsForWeek, dayStripDates, localDateOnly, sessionsForDate, weekProgressSummary } from '@/features/execution/viewModel';
import { SessionCard, StateCard } from '@/features/execution/components';
import { journeyWorkoutSummary, presentAuthoredWorkout } from '@/features/execution/workoutPresentation';
import { TrainingJourneyOverview } from '@/features/execution/TrainingJourneyOverview';
import { ActiveTrainingJourney } from '@/features/execution/ActiveTrainingJourney';
import { nextScheduledAssignments, publishedWeekStops } from '@/features/execution/trainingJourney';
import { usePlanAvailability } from '@/features/execution/usePlanAvailability';
import { PlanAvailabilityCard } from '@/features/execution/PlanAvailabilityCard';
import { experimental5kPreviewEnabled } from '@/config/experimental5kPreview';
import { Experimental5kPreviewCard } from '@/features/execution/Experimental5kPreviewCard';
import { useExperimentalHalfMarathonPreview } from '@/features/execution/useExperimentalHalfMarathonPreview';
import { ExperimentalHalfMarathonPreviewCard } from '@/features/execution/ExperimentalHalfMarathonPreviewCard';
import { useAuth } from '@/features/auth/AuthProvider';
import { publishCurrentBeginner5kWeekOne } from '@/application/currentBeginner5kPublication';
import { planPreviewIdentityKey } from '@/application/planPreviewIdentity';
import { selectResearchPreview } from '@/features/execution/planResearchPreviewSelection';
import { initialPlanFocusRefreshState, nextPlanFocusRefresh, saveSelectedPreviewWeek, selectedPreviewWeek } from '@/features/execution/planPreviewRefreshLifecycle';
import { programmeSelectionIdentity } from '@/features/execution/researchPlanPresentation';
import { saveCurrentHalfMarathonPathwayIntent } from '@/application/halfMarathonPathwayIntent';
import type { HalfMarathonPathwayChoice } from '@/domain/planning/halfMarathonPathwayIntent';
import { acquirePathwaySave, releasePathwaySave } from '@/features/execution/pathwaySaveGuard';
import { EventDistancePlanCard } from '@/features/execution/EventDistancePlanCard';
import { PreparedPlanCandidateNotice } from '@/features/execution/PreparedPlanCandidateNotice';
import { activateApprovedDynamicDistancePlan } from '@/application/approvedDynamicDistancePlan';

export default function PlanScreen() {
  const { user } = useAuth();
  return <AccountPlanScreen key={user?.id ?? 'signed-out'} />;
}
function AccountPlanScreen() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const selectedDate = date && isDateOnly(date) ? date : localDateOnly() as DateOnly;
  const { status, data, error, reload } = useActivePlan();
  const availability = usePlanAvailability();
  const previewContext = availability.data?.previewContext;
  const previewIdentity = previewContext ? planPreviewIdentityKey(previewContext) : 'loading';
  const pathwayRevision = previewContext?.pathwayRevision ?? null;
  const experimentalHalfPreview = useExperimentalHalfMarathonPreview(experimental5kPreviewEnabled, previewContext ?? null);
  const reloadExperimentalHalfPreview = experimentalHalfPreview.reload;
  const reloadAvailability = availability.reload;
  const focusRefreshState = useRef(initialPlanFocusRefreshState);
  const [previewWeeks, setPreviewWeeks] = useState<Record<string, number>>({});
  const [publicationError, setPublicationError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [pathwaySaving, setPathwaySaving] = useState(false);
  const [pathwayError, setPathwayError] = useState<string | null>(null);
  const publicationInFlight = useRef(false);
  const pathwaySaveInFlight = useRef(false);
  const selectPreviewWeek = useCallback((identity: string, maximumWeek: number, week: number) => {
    setPreviewWeeks((current) => saveSelectedPreviewWeek(current, identity, week, maximumWeek));
  }, []);
  useFocusEffect(useCallback(() => {
    const decision = nextPlanFocusRefresh(focusRefreshState.current);
    focusRefreshState.current = decision.state;
    if (decision.refreshActivePlan || decision.refreshAvailability) {
      void Promise.all([decision.refreshActivePlan ? reload() : Promise.resolve(), decision.refreshAvailability ? reloadAvailability() : Promise.resolve()]);
    }
  }, [reload, reloadAvailability]));

  const publishWeekOne = useCallback(async () => {
    if (publicationInFlight.current) return;
    publicationInFlight.current = true;
    setPublishing(true);
    setPublicationError(null);
    try {
      const result = await publishCurrentBeginner5kWeekOne();
      if (result.status.code !== 'plan_ready') throw new Error(result.status.message);
      await Promise.all([reload(), reloadAvailability()]);
    } catch (publishError) {
      setPublicationError(publishError instanceof Error ? publishError.message : 'The plan could not be activated. Please try again.');
      await Promise.all([reload(), reloadAvailability()]);
    } finally {
      publicationInFlight.current = false;
      setPublishing(false);
    }
  }, [reload, reloadAvailability]);
  const activateDynamicPlan = useCallback(async () => {
    if (publicationInFlight.current) return;
    publicationInFlight.current = true;
    setPublishing(true);
    setPublicationError(null);
    try {
      const result = await activateApprovedDynamicDistancePlan();
      await Promise.all([reload(), reloadAvailability()]);
      if (result.cloudBackupPending) Alert.alert('Plan saved on this phone', 'Cloud backup is pending. Reconnect and use Back up now in Settings.');
    } catch (activationError) {
      const message = activationError instanceof Error ? activationError.message : 'The plan could not be activated. Please try again.';
      setPublicationError(message);
      Alert.alert('Plan not activated', message);
      await Promise.all([reload(), reloadAvailability()]);
    } finally {
      publicationInFlight.current = false;
      setPublishing(false);
    }
  }, [reload, reloadAvailability]);
  const choosePathway = useCallback(async (choice: HalfMarathonPathwayChoice) => {
    if (!acquirePathwaySave(pathwaySaveInFlight)) return;
    setPathwaySaving(true); setPathwayError(null);
    try {
      await saveCurrentHalfMarathonPathwayIntent(choice, pathwayRevision);
      await reloadAvailability();
    } catch (saveError) {
      setPathwayError(saveError instanceof Error ? saveError.message : 'The pathway choice could not be saved. Try again.');
    } finally { releasePathwaySave(pathwaySaveInFlight); setPathwaySaving(false); }
  }, [pathwayRevision, reloadAvailability]);
  const preparedCandidate = availability.data?.preparedCandidate;
  const dynamicActivation = preparedCandidate && !preparedCandidate.staleAgainstCurrentProfile.changed && !preparedCandidate.healthHold.active
    && preparedCandidate.candidate.provenance.policyVersion === '4.2.0-draft'
    ? { label: publishing ? 'Activating plan…' : 'Activate training plan', onPress: activateDynamicPlan, disabled: publishing }
    : undefined;
  // Regeneration is always an explicit action. The repository transaction and
  // its serialized writer keep the supersede/insert pair atomic.
  const regeneratePreparedPlan = useCallback(async () => {
    const result = await reloadAvailability({ regenerate: true });
    if (result?.preparedCandidate) Alert.alert('Calendar updated', 'Your calendar now uses your saved running information.');
  }, [reloadAvailability]);
  const regenerateHalfMarathonPlan = useCallback(() => {
    void regeneratePreparedPlan();
    void reloadExperimentalHalfPreview();
  }, [reloadExperimentalHalfPreview, regeneratePreparedPlan]);

  if (availability.status === 'loading') return <Screen><AppText variant="meta">YOUR PLAN</AppText><StateCard title="Checking plan availability">Reviewing this account’s saved profile and plan status.</StateCard></Screen>;
  if (availability.status === 'unavailable') return <Screen><AppText variant="meta">YOUR PLAN</AppText><StateCard actionLabel="Try again" onAction={availability.reload} title="Plan status unavailable">{availability.error ?? 'Your plan availability could not be read while offline.'}</StateCard></Screen>;
  if (availability.data?.activeSnapshot?.plan.mode === 'real' && availability.data.state !== 'active_approved') {
    const paused = availability.data.activeSnapshot.plan.recommendationState === 'health_hold';
    return <Screen><AppText variant="meta">YOUR PLAN</AppText><StateCard actionLabel="Review plan" onAction={() => router.push('/plan-review' as Href)} title={paused ? 'Training is paused' : 'Plan needs review'}>{paused ? 'A reported concern keeps future workout recommendations paused.' : 'Review the saved activity and validate the remaining schedule before training continues.'}</StateCard></Screen>;
  }
  if (availability.data && availability.data.state !== 'active_approved') {
    const researchHistory = experimental5kPreviewEnabled ? <Button label="Saved preparation blocks" tone="secondary" onPress={() => router.push('/research-foundation' as Href)} /> : null;
    const goal = availability.data.previewContext.goal;
    const publication = availability.data.beginner5kPublication;
    const eventDistanceCandidate = availability.data.eventDistanceCandidate;
    if ((goal === '5k' || goal === '10k' || goal === 'marathon') && eventDistanceCandidate) {
      const candidateIdentity = eventDistanceCandidate.kind === 'plan'
        ? programmeSelectionIdentity(previewIdentity, { kind: eventDistanceCandidate.goalFamily, policyReference: `${eventDistanceCandidate.policy.id}@${eventDistanceCandidate.policy.version}`, id: `${eventDistanceCandidate.weeks[0]?.workouts[0]?.date ?? ''}:${eventDistanceCandidate.weeks.at(-1)?.workouts.at(-1)?.date ?? ''}` })
        : `${previewIdentity}:${eventDistanceCandidate.goalFamily}:blocked:${eventDistanceCandidate.reasonCodes.join(':')}`;
      const maximumWeek = eventDistanceCandidate.kind === 'plan' ? eventDistanceCandidate.weeks.length : 1;
      const card = <EventDistancePlanCard value={eventDistanceCandidate} selectedWeek={selectedPreviewWeek(previewWeeks, candidateIdentity, maximumWeek)} onSelectedWeekChange={(week, max) => selectPreviewWeek(candidateIdentity, max, week)} onRegenerate={regeneratePreparedPlan} leading={<><PreparedPlanCandidateNotice value={preparedCandidate} onRegenerate={regeneratePreparedPlan} />{publicationError && <AppText>{publicationError}</AppText>}</>} primaryAction={dynamicActivation} />;
      return eventDistanceCandidate.kind === 'plan' ? card : <Screen><PreparedPlanCandidateNotice value={preparedCandidate} onRegenerate={regeneratePreparedPlan} />{card}</Screen>;
    }
    if (experimental5kPreviewEnabled && goal === '5k' && publication?.preview) {
      const preview = publication.preview;
      const programmeIdentity = programmeSelectionIdentity(previewIdentity, { kind: 'beginner_5k', policyReference: `${preview.pathway.id}@${preview.pathway.version}`, id: `${preview.scheduleAnchor}:${preview.sessions[0]?.date ?? ''}:${preview.sessions.at(-1)?.date ?? ''}` });
      const card = <Experimental5kPreviewCard value={preview} selectedWeek={selectedPreviewWeek(previewWeeks, programmeIdentity, 12)} onSelectedWeekChange={(week) => selectPreviewWeek(programmeIdentity, 12, week)} onRegenerate={regeneratePreparedPlan} canPublish={publication.canPublish} onPublish={publishWeekOne} publishing={publishing} publicationError={publicationError} leading={<PreparedPlanCandidateNotice value={preparedCandidate} />} />;
      return preview.kind === 'preview' ? card : <Screen><PreparedPlanCandidateNotice value={preparedCandidate} />{card}</Screen>;
    }
    const halfSimulation = preparedCandidate?.payload.kind === 'half_marathon' ? preparedCandidate.payload.simulation : null;
    if (goal === 'half_marathon' && halfSimulation && previewContext?.pathwayChoice !== 'foundation') {
      const preview = halfSimulation;
      const candidateIdentity = programmeSelectionIdentity(previewIdentity, { kind: 'half_marathon', policyReference: `${preview.policy.id}@${preview.policy.version}`, id: `${preview.weeks[0]?.workouts[0]?.date ?? ''}:${preview.weeks.at(-1)?.workouts.at(-1)?.date ?? ''}` });
      const maximumWeek = preview.weeks.length;
      return <ExperimentalHalfMarathonPreviewCard value={preview} selectedWeek={selectedPreviewWeek(previewWeeks, candidateIdentity, maximumWeek)} onSelectedWeekChange={(week, max) => selectPreviewWeek(candidateIdentity, max, week)} onRegenerate={regenerateHalfMarathonPlan} showPathwaySelector={false} pathwayChoice={previewContext?.pathwayChoice ?? null} pathwaySaving={pathwaySaving} pathwayError={pathwayError} onPathwayChoice={choosePathway} leading={<><PreparedPlanCandidateNotice value={preparedCandidate} onRegenerate={regenerateHalfMarathonPlan} />{publicationError && <AppText>{publicationError}</AppText>}{researchHistory}</>} primaryAction={dynamicActivation} />;
    }
    const blockedHalfCandidate = availability.data.halfMarathonCandidate;
    if (goal === 'half_marathon' && blockedHalfCandidate && previewContext?.pathwayChoice !== 'foundation') {
      const candidateIdentity = programmeSelectionIdentity(previewIdentity, { kind: 'half_marathon', policyReference: 'blocked', id: blockedHalfCandidate.reasonCodes.join(':') });
      return <Screen><PreparedPlanCandidateNotice value={preparedCandidate} onRegenerate={regenerateHalfMarathonPlan} />{researchHistory}<ExperimentalHalfMarathonPreviewCard value={blockedHalfCandidate} selectedWeek={selectedPreviewWeek(previewWeeks, candidateIdentity, 1)} onSelectedWeekChange={(week, max) => selectPreviewWeek(candidateIdentity, max, week)} onRegenerate={regenerateHalfMarathonPlan} showPathwaySelector={false} pathwayChoice={previewContext?.pathwayChoice ?? null} pathwaySaving={pathwaySaving} pathwayError={pathwayError} onPathwayChoice={choosePathway} /></Screen>;
    }
    const researchPreview = selectResearchPreview(experimental5kPreviewEnabled, goal, previewIdentity, experimentalHalfPreview);
    if (researchPreview.kind === 'preview') {
      const preview = researchPreview.value;
      const programmeIdentity = programmeSelectionIdentity(previewIdentity, preview.kind === 'foundation_program'
        ? { kind: 'foundation', policyReference: preview.policyReference, id: `${preview.workouts[0]?.date ?? ''}:${preview.workouts.at(-1)?.date ?? ''}` }
        : preview.kind === 'simulation'
          ? { kind: 'half_marathon', policyReference: `${preview.policy.id}@${preview.policy.version}`, id: `${preview.weeks[0]?.workouts[0]?.date ?? ''}:${preview.weeks.at(-1)?.workouts.at(-1)?.date ?? ''}` }
          : { kind: 'foundation', policyReference: 'blocked', id: preview.reasonCodes.join(':') });
      const maximumWeek = preview.kind === 'foundation_program' ? preview.weeks.length : preview.kind === 'simulation' ? preview.weeks.length : 1;
      const card = <ExperimentalHalfMarathonPreviewCard value={preview} selectedWeek={selectedPreviewWeek(previewWeeks, programmeIdentity, maximumWeek)} onSelectedWeekChange={(week, max) => selectPreviewWeek(programmeIdentity, max, week)} foundation={researchPreview.foundation} showPathwaySelector={false} onRegenerate={regenerateHalfMarathonPlan} pathwayChoice={previewContext?.pathwayChoice ?? null} pathwaySaving={pathwaySaving} pathwayError={pathwayError} onPathwayChoice={choosePathway} leading={<><PreparedPlanCandidateNotice value={preparedCandidate} onRegenerate={regenerateHalfMarathonPlan} />{researchHistory}</>} />;
      return preview.kind === 'simulation' ? card : <Screen><PreparedPlanCandidateNotice value={preparedCandidate} onRegenerate={regenerateHalfMarathonPlan} />{researchHistory}{card}</Screen>;
    }
    if (researchPreview.kind === 'loading') return <Screen>{researchHistory}<AppText variant="meta">YOUR PLAN</AppText><AppText variant="title">Training plan</AppText><StateCard title="Building your calendar">Comparing your saved information with the available training pathways.</StateCard></Screen>;
    if (researchPreview.kind === 'error') return <Screen>{researchHistory}<AppText variant="meta">YOUR PLAN</AppText><AppText variant="title">Training plan</AppText><StateCard actionLabel="Try again" onAction={reloadExperimentalHalfPreview} title="Training plan unavailable">{researchPreview.message}</StateCard></Screen>;
    if (experimental5kPreviewEnabled && goal === '5k' && !publication?.preview && publication) return <Screen>{researchHistory}<AppText variant="meta">YOUR PLAN</AppText><AppText variant="title">Training plan</AppText><PlanAvailabilityCard value={availability.data} /></Screen>;
    return <Screen>{researchHistory}<AppText variant="meta">YOUR PLAN</AppText><AppText variant="title">Training plan</AppText><PlanAvailabilityCard value={availability.data} /></Screen>;
  }
  if (status === 'loading') return <Screen><AppText variant="meta">YOUR PLAN</AppText><StateCard title="Opening your calendar">Your saved training week is loading.</StateCard></Screen>;
  if (status === 'unavailable') return <Screen><AppText variant="meta">YOUR PLAN</AppText><StateCard actionLabel="Try again" onAction={reload} title="Calendar unavailable">{error ?? 'Your saved training week could not be read. No workout is shown until it is available.'}</StateCard></Screen>;
  if (!data) return <Screen><AppText variant="meta">YOUR PLAN</AppText><AppText variant="title">Training calendar</AppText><StateCard title="No active plan yet">Your calendar will appear here after an eligible plan is created and activated.</StateCard></Screen>;
  if (data.snapshot.plan.recommendationState !== 'active') return <Screen><AppText variant="meta">YOUR PLAN</AppText><StateCard actionLabel="Review plan" onAction={() => router.push('/plan-review' as Href)} title={data.snapshot.plan.recommendationState === 'health_hold' ? 'Training is paused' : 'Plan needs review'}>{data.snapshot.plan.recommendationState === 'health_hold' ? 'A reported concern keeps future workout recommendations paused.' : 'Review the saved activity and validate the remaining schedule before training continues.'}</StateCard></Screen>;
  if (availability.data?.startingLongRunReview) {
    const { currentMinutes, suggestedMinutes } = availability.data.startingLongRunReview;
    return <Screen><AppText variant="meta">YOUR PLAN</AppText><StateCard actionLabel="Review corrected start" onAction={() => router.push('/plan-review' as Href)} title="Opening long run needs review">The saved plan starts with a {currentMinutes}-minute long run. Your comfortable running and longest-session answers support a {suggestedMinutes}-minute starting target. Review this correction before following that first long run.</StateCard></Screen>;
  }

  return data.snapshot.assignments.length
    ? <ActiveTrainingJourney data={data} selectedDate={selectedDate} />
    : <ActiveJourney data={data} selectedDate={selectedDate} linkedDate={Boolean(date && isDateOnly(date))} />;
}

type ActivePlanData = NonNullable<ReturnType<typeof useActivePlan>['data']>;

function ActiveJourney({ data, selectedDate, linkedDate }: { data: ActivePlanData; selectedDate: DateOnly; linkedDate: boolean }) {
  const today = localDateOnly() as DateOnly;
  const assignments = data.snapshot.assignments;
  const days = dayStripDates(selectedDate);
  const week = assignmentsForWeek(assignments, selectedDate);
  const stops = publishedWeekStops(assignments);
  const progress = weekProgressSummary(assignments, data.resolutions, selectedDate, today);
  const selectedSessions = sessionsForDate(assignments, data.resolutions, selectedDate, today);
  const nextAssignments = selectedSessions.length ? [] : nextScheduledAssignments(assignments, selectedDate);
  const focusSessions = selectedSessions.length
    ? selectedSessions
    : nextAssignments.flatMap((assignment) => sessionsForDate([assignment], data.resolutions, assignment.plannedDate, today));
  const focusDate = focusSessions[0]?.assignment.plannedDate;
  const weekStart = days[0]?.date ?? selectedDate;
  const weekEnd = days[6]?.date ?? selectedDate;
  const weekHeading = `${shortDate(weekStart)} – ${shortDate(weekEnd)}`;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const trailTop = useRef<number | null>(null);
  const rowPositions = useRef(new Map<string, number>());
  const lastScrolled = useRef<string | null>(null);
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (mounted) setReduceMotion(value); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    if (!linkedDate || lastScrolled.current === selectedDate) return;
    const row = rowPositions.current.get(selectedDate);
    if (trailTop.current === null || row === undefined) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, trailTop.current + row - 24), animated: !reduceMotion });
    lastScrolled.current = selectedDate;
  }, [layoutVersion, linkedDate, reduceMotion, selectedDate]);

  const selectDate = (next: string) => {
    if (!isDateOnly(next)) return;
    if (next === selectedDate) {
      const row = rowPositions.current.get(next);
      if (trailTop.current !== null && row !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, trailTop.current + row - 24), animated: !reduceMotion });
      return;
    }
    lastScrolled.current = null;
    router.replace(`/plan?date=${next}` as Href);
  };

  return <Screen backgroundColor={journey.canvas} scrollRef={scrollRef}>
    <View style={styles.journeyHeader}>
      <AppText variant="meta" style={styles.journeyEyebrow}>YOUR PLAN</AppText>
      <AppText style={styles.journeyTitle}>Your training journey</AppText>
      <AppText style={styles.journeyIntro}>See where you are and what comes next.</AppText>
    </View>

    <TrainingJourneyOverview stops={stops} selectedDate={selectedDate} today={today} resolutions={data.resolutions} onSelectWeek={selectDate} />

    <View style={styles.focusCard}>
      <AppText variant="meta" style={styles.focusEyebrow}>{selectedDate === today ? 'TODAY' : fullDate(selectedDate)}</AppText>
      <AppText style={styles.focusTitle}>{selectedSessions.length ? selectedSessions.length === 1 ? 'Your workout' : `${selectedSessions.length} workouts` : 'Recovery day'}</AppText>
      {!selectedSessions.length && <AppText style={styles.focusCopy}>No workout is scheduled for {selectedDate === today ? 'today' : 'this day'}. Recovery is part of the plan.</AppText>}
      {!selectedSessions.length && focusDate && <AppText variant="meta" style={styles.nextLabel}>NEXT WORKOUT · {fullDate(focusDate)}</AppText>}
      {focusSessions.map((session) => {
        const workout = presentAuthoredWorkout(session.prescription, session.assignment.role, data.units);
        const detail = [workout.target, journeyWorkoutSummary(workout)].filter(Boolean).join(' · ');
        const destination = { pathname: '/workout/[sessionId]', params: { sessionId: session.assignment.id } } as unknown as Href;
        return <View key={session.assignment.id} style={styles.focusWorkout}>
          <View style={styles.focusWorkoutCopy}>
            <AppText style={styles.focusCategory}>{workout.category}</AppText>
            <AppText style={styles.focusWorkoutTitle}>{workout.title}</AppText>
            {detail && <AppText style={styles.focusSummary}>{detail}</AppText>}
          </View>
          <Link href={destination} asChild><Pressable accessibilityRole="button" accessibilityLabel={`View ${workout.title} workout on ${fullDate(session.assignment.plannedDate)}`} style={styles.focusAction}><AppText style={styles.focusActionText}>View workout ›</AppText></Pressable></Link>
        </View>;
      })}
      {!selectedSessions.length && focusDate && <Pressable accessibilityRole="button" accessibilityLabel={`Show ${fullDate(focusDate)} in the training week`} onPress={() => selectDate(focusDate)} style={styles.showDay}><AppText style={styles.showDayText}>Show that day in the journey ›</AppText></Pressable>}
      {!selectedSessions.length && !focusDate && <AppText style={styles.focusCopy}>No later workout has been published yet.</AppText>}
    </View>

    <View style={styles.weekCard}>
      <View style={styles.weekTop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous week" onPress={() => selectDate(addCalendarDays(selectedDate, -7))} style={styles.weekArrow}><AppText style={styles.weekArrowText}>‹</AppText></Pressable>
        <View style={styles.weekCenter}><AppText style={styles.weekRange}>{weekHeading}</AppText><AppText style={styles.weekProgress}>{progress.scheduled ? `${progress.completed} of ${progress.scheduled} complete` : 'No workouts published this week'}</AppText></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Next week" onPress={() => selectDate(addCalendarDays(selectedDate, 7))} style={styles.weekArrow}><AppText style={styles.weekArrowText}>›</AppText></Pressable>
      </View>
      {(progress.partial > 0 || progress.unreported > 0) && <AppText style={styles.progressDetail}>{[progress.partial ? `${progress.partial} partial` : null, progress.unreported ? `${progress.unreported} need a check-in` : null].filter(Boolean).join(' · ')}</AppText>}
      <View style={styles.dayStrip} accessibilityLabel="Seven day training calendar">
        {days.map(({ day, date: dayDate }) => {
          const entries = sessionsForDate(assignments, data.resolutions, dayDate, today);
          const selected = selectedDate === dayDate;
          const isToday = today === dayDate;
          const completed = entries.length > 0 && entries.every((entry) => entry.state === 'completed');
          const status = completed ? 'completed' : entries.some((entry) => entry.state === 'partial') ? 'partially completed' : entries.some((entry) => entry.state === 'skipped') ? 'skipped' : entries.some((entry) => entry.state === 'past_unresolved') ? 'check-in needed' : entries.length ? 'scheduled' : 'recovery day';
          return <Pressable key={dayDate} accessibilityRole="button" accessibilityLabel={`${day} ${fullDate(dayDate)}, ${entries.length ? `${entries.length} workout${entries.length === 1 ? '' : 's'}, ` : ''}${status}${isToday ? ', today' : ''}${selected ? ', selected' : ''}`} accessibilityState={{ selected }} onPress={() => selectDate(dayDate)} style={[styles.day, isToday && styles.dayToday, selected && styles.daySelected]}>
            <AppText style={styles.dayName}>{day}</AppText><AppText style={styles.dayNumber}>{dayDate.slice(-2)}</AppText><AppText style={[styles.dayStatus, completed && styles.dayDone]}>{completed ? '✓' : entries.length ? '•' : '–'}</AppText>
          </Pressable>;
        })}
      </View>
    </View>

    <View style={styles.trailHeading}><AppText style={styles.trailTitle}>This week</AppText><AppText style={styles.trailCount}>{week.length} WORKOUT{week.length === 1 ? '' : 'S'}</AppText></View>
    <View style={styles.trail} onLayout={(event) => { trailTop.current = event.nativeEvent.layout.y; setLayoutVersion((value) => value + 1); }}>
      <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={styles.railLine} />
      {days.map(({ day, date: dayDate }) => {
        const sessions = sessionsForDate(assignments, data.resolutions, dayDate, today);
        const selected = selectedDate === dayDate;
        const isToday = today === dayDate;
        return <View key={dayDate} style={styles.daySection} onLayout={(event) => { rowPositions.current.set(dayDate, event.nativeEvent.layout.y); setLayoutVersion((value) => value + 1); }}>
          <View style={styles.dayHeading}><AppText style={styles.dayHeadingText}>{day} · {shortDate(dayDate)}</AppText>{isToday && <AppText style={styles.todayLabel}>TODAY</AppText>}{selected && <AppText style={styles.selectedLabel}>SELECTED</AppText>}</View>
          {sessions.length ? sessions.map((session) => <View key={session.assignment.id} style={styles.trailRow}>
            <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.markerSlot}><View style={[styles.marker, session.state === 'completed' && styles.markerCompleted, session.state === 'partial' && styles.markerPartial, session.state === 'skipped' && styles.markerSkipped, session.state === 'past_unresolved' && styles.markerReview]}>{session.state === 'completed' && <AppText style={styles.markerCheck}>✓</AppText>}</View></View>
            <View style={styles.sessionGroup}><SessionCard session={session} units={data.units} showMenu appearance="journey" selected={selected} /></View>
          </View>) : <View style={styles.recoveryRow}><View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.markerSlot}><View style={styles.recoveryMarker} /></View><AppText style={styles.recoveryText}>Recovery day · no workout scheduled</AppText></View>}
        </View>;
      })}
    </View>
  </Screen>;
}

function shortDate(date: string): string { return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }
function fullDate(date: string): string { return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }); }

const styles = StyleSheet.create({
  journeyHeader: { gap: 4 }, journeyEyebrow: { color: journey.moss }, journeyTitle: { color: journey.ink, fontSize: 32, fontWeight: '800', letterSpacing: -0.8, lineHeight: 38 }, journeyIntro: { color: journey.mutedInk, fontSize: 15, lineHeight: 22 },
  focusCard: { backgroundColor: journey.surface, borderColor: journey.divider, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, gap: spacing.sm, padding: spacing.md },
  focusEyebrow: { color: journey.moss }, focusTitle: { color: journey.ink, fontSize: 23, fontWeight: '700', lineHeight: 29 }, focusCopy: { color: journey.mutedInk, fontSize: 14, lineHeight: 20 }, nextLabel: { color: journey.moss, marginTop: spacing.xs },
  focusWorkout: { borderTopColor: journey.divider, borderTopWidth: StyleSheet.hairlineWidth, gap: spacing.xs, paddingTop: spacing.sm }, focusWorkoutCopy: { gap: 3 }, focusCategory: { color: journey.moss, fontSize: 12, fontWeight: '700' }, focusWorkoutTitle: { color: journey.ink, fontSize: 18, fontWeight: '700' }, focusSummary: { color: journey.mutedInk, fontSize: 14, lineHeight: 20 },
  focusAction: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44, paddingHorizontal: spacing.xs }, focusActionText: { color: journey.coral, fontSize: 15, fontWeight: '700' }, showDay: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44, paddingHorizontal: spacing.xs }, showDayText: { color: journey.moss, fontSize: 14, fontWeight: '700' },
  weekCard: { backgroundColor: journey.surface, borderColor: journey.divider, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, gap: spacing.sm, padding: spacing.sm }, weekTop: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }, weekArrow: { alignItems: 'center', justifyContent: 'center', minHeight: 48, minWidth: 48 }, weekArrowText: { color: journey.ink, fontSize: 31, lineHeight: 34 }, weekCenter: { alignItems: 'center', flex: 1, gap: 2 }, weekRange: { color: journey.ink, fontSize: 16, fontWeight: '700', textAlign: 'center' }, weekProgress: { color: journey.mutedInk, fontSize: 12, textAlign: 'center' }, progressDetail: { color: journey.moss, fontSize: 12, textAlign: 'center' },
  dayStrip: { flexDirection: 'row', gap: 3, justifyContent: 'space-between' }, day: { alignItems: 'center', backgroundColor: journey.surface, borderColor: journey.divider, borderRadius: 11, borderWidth: 1, flex: 1, gap: 1, justifyContent: 'center', minHeight: 72, minWidth: 40, paddingVertical: 4 }, dayToday: { backgroundColor: '#E8EDDF', borderColor: journey.moss }, daySelected: { borderColor: journey.coral, borderWidth: 2 }, dayName: { color: journey.mutedInk, fontSize: 10, fontWeight: '700' }, dayNumber: { color: journey.ink, fontSize: 17, fontWeight: '700' }, dayStatus: { color: journey.mutedInk, fontSize: 15, lineHeight: 18 }, dayDone: { color: journey.moss },
  trailHeading: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between', marginBottom: -spacing.sm }, trailTitle: { color: journey.ink, fontSize: 22, fontWeight: '700' }, trailCount: { color: journey.mutedInk, fontSize: 11, fontWeight: '700' }, trail: { gap: spacing.sm, paddingBottom: spacing.lg, position: 'relative' }, railLine: { backgroundColor: journey.divider, bottom: 12, left: 11, position: 'absolute', top: 14, width: 2 }, daySection: { gap: spacing.xs }, dayHeading: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, minHeight: 34, paddingLeft: 36 }, dayHeadingText: { color: journey.ink, fontSize: 14, fontWeight: '700' }, todayLabel: { color: journey.moss, fontSize: 10, fontWeight: '700' }, selectedLabel: { color: journey.coral, fontSize: 10, fontWeight: '700' },
  trailRow: { alignItems: 'flex-start', flexDirection: 'row', gap: spacing.xs }, markerSlot: { alignItems: 'center', justifyContent: 'flex-start', paddingTop: 18, width: 24 }, marker: { alignItems: 'center', backgroundColor: journey.surface, borderColor: journey.moss, borderRadius: 11, borderWidth: 2, height: 22, justifyContent: 'center', width: 22 }, markerCompleted: { backgroundColor: journey.moss }, markerPartial: { backgroundColor: '#F9D442', borderColor: '#A68300' }, markerSkipped: { backgroundColor: journey.divider, borderColor: journey.mutedInk }, markerReview: { borderColor: journey.coral }, markerCheck: { color: journey.surface, fontSize: 13, fontWeight: '800', lineHeight: 16 }, sessionGroup: { flex: 1, minWidth: 0 },
  recoveryRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs, minHeight: 44 }, recoveryMarker: { backgroundColor: journey.divider, borderRadius: 5, height: 10, width: 10 }, recoveryText: { color: journey.mutedInk, fontSize: 13, lineHeight: 18 },
});
