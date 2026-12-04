import type { PreparedPlanPayload } from '@/application/preparedPlanCandidate';
import { presentBeginner5kPlan, presentPolicyWorkout, type ResearchPlanWorkout } from '@/features/execution/researchPlanPresentation';

/**
 * Presentation-only result for a calendar day: either the workouts scheduled
 * on `todayDate`, or a rest day carrying the next future workout (null once
 * the plan has no workouts left after today).
 */
export type CalendarDaySelection =
  | Readonly<{ kind: 'workout'; workouts: readonly ResearchPlanWorkout[] }>
  | Readonly<{ kind: 'rest'; nextWorkout: ResearchPlanWorkout | null }>;

/**
 * Flatten a prepared payload into calendar workouts without touching dates,
 * targets, or policies. Input payloads are never mutated; the result is a
 * fresh copy ordered by ISO date, then by id as a stable tie-break so
 * multiple workouts on the same date keep a deterministic order.
 */
export function preparedCalendarWorkouts(payload: PreparedPlanPayload): readonly ResearchPlanWorkout[] {
  const workouts = payload.kind === 'experimental_5k'
    ? presentBeginner5kPlan(payload.preview).workouts
    : (payload.kind === 'event_distance' ? payload.candidate.weeks : payload.simulation.weeks)
      .flatMap((week) => week.workouts)
      .map((workout) => presentPolicyWorkout(workout));
  return sortedCalendarCopy(workouts);
}

/**
 * Select today's workouts when any are scheduled (all of them, supporting
 * multiple sessions on one date); otherwise select only strictly future
 * workouts to surface the next one. Inputs are never mutated.
 */
export function selectCalendarDay(workouts: readonly ResearchPlanWorkout[], todayDate: string): CalendarDaySelection {
  const ordered = sortedCalendarCopy(workouts);
  const today = ordered.filter((workout) => workout.date === todayDate);
  if (today.length > 0) return { kind: 'workout', workouts: today };
  return { kind: 'rest', nextWorkout: ordered.find((workout) => workout.date > todayDate) ?? null };
}

function sortedCalendarCopy(workouts: readonly ResearchPlanWorkout[]): readonly ResearchPlanWorkout[] {
  return [...workouts].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
