import { authoredRecoveryDay } from '@/domain/coachMilestones';
import { PlanCoachMoment } from '@/features/milestones/PlanCoachMoment';
import { useMemo, useState } from 'react';
import { router, type Href } from 'expo-router';
import type { DateOnly } from '@/domain/calendar/dateOnly';
import type { useActivePlan } from './useActivePlan';
import { sessionsForDate, localDateOnly } from './viewModel';
import { presentAuthoredTimeline, presentAuthoredWorkout } from './workoutPresentation';
import type { ResearchPlanWorkout } from './researchPlanPresentation';
import { ResearchPlanJourney } from './ResearchPlanJourney';
import { formatPaceRange } from './pacePresentation';

type ActivePlanData = NonNullable<ReturnType<typeof useActivePlan>['data']>;

/** The same workout route, backed by saved assignments and resolutions. */
export function ActiveTrainingJourney({ data, selectedDate }: { data: ActivePlanData; selectedDate: DateOnly }) {
  const [leadingVisible, setLeadingVisible] = useState(true);
  const today = localDateOnly();
  const sessions = useMemo(() => data.snapshot.assignments.flatMap((assignment) =>
    sessionsForDate([assignment], data.resolutions, assignment.plannedDate, today),
  ).sort((a, b) => a.assignment.plannedDate.localeCompare(b.assignment.plannedDate) || a.assignment.id.localeCompare(b.assignment.id)), [data, today]);
  const workouts: (ResearchPlanWorkout & { effortCue: string })[] = sessions.map((session) => {
    const { assignment, prescription } = session;
    const presentation = presentAuthoredWorkout(prescription, assignment.role, data.units);
    const paceRange = prescription.steps.find(step => step.paceRange)?.paceRange;
    return {
      id: assignment.id,
      date: assignment.plannedDate,
      week: prescription.week,
      ...presentation,
      timeline: presentAuthoredTimeline(prescription.steps, data.units),
      requirement: 'required',
      paceGuidance: paceRange ? `Pace · ${formatPaceRange(paceRange)}` : null,
      expectedDistanceKm: null,
      effortCue: prescription.effortCue,
    };
  });
  const selected = workouts.find((item) => item.date === selectedDate)
    ?? workouts.find((item) => item.date > selectedDate)
    ?? workouts.at(-1);
  const selectedWeek = selected?.week ?? 1;
  const recovery = authoredRecoveryDay(data.snapshot, selectedDate);
  const states = Object.fromEntries(sessions.map((session) => [session.assignment.id, session.state]));
  const hasWorkoutOnSelectedDate = workouts.some((item) => item.date === selectedDate);
  const recoveryMessage = hasWorkoutOnSelectedDate ? undefined : selectedDate === today
    ? 'No workout today. Your next scheduled run is below.'
    : `No workout on ${selectedDate}. ${selected && selected.date > selectedDate ? 'The next scheduled run is below.' : 'This is the latest published workout.'}`;
  const goToWeek = (week: number) => {
    const first = workouts.find((item) => item.week === week);
    if (first) router.replace(`/plan?date=${first.date}` as Href);
  };
  return <ResearchPlanJourney
    plan={{ goalLabel: 'Your plan', weeks: Math.max(1, ...workouts.map((item) => item.week)), workouts }}
    leading={<PlanCoachMoment data={data} recovery={recovery} week={selectedWeek} active={leadingVisible} />}
    startAtLeading={recovery}
    onLeadingVisibilityChange={setLeadingVisible}
    selectedWeek={selectedWeek}
    selectedWorkoutId={selected?.id}
    states={states}
    recoveryMessage={recoveryMessage}
    onWeekChange={goToWeek}
    onSelectWorkout={(workout) => { if (workout.date !== selectedDate) router.replace(`/plan?date=${workout.date}` as Href); }}
    onOpenWorkout={(workout) => router.push({ pathname: '/workout/[sessionId]', params: { sessionId: workout.id } } as Href)}
    onLogResult={(workout) => router.push({ pathname: '/log/[sessionId]', params: { sessionId: workout.id } } as Href)}
  />;
}
