import type { ExecutionState } from './viewModel';

/** Marker fills for the Plan training journey. Pending is the idle grey; the next stop is gold. */
export const JOURNEY_WORKOUT_FILL = {
  pending: '#A0A0A0',
  completed: '#82CB8C',
  missed: '#F47373',
  partial: '#F59A4C',
} as const;

/** Gold fill reserved for the single next-eligible pending stop. */
export const JOURNEY_WORKOUT_NEXT_FILL = '#F9D442';

export type JourneyWorkoutTone = keyof typeof JOURNEY_WORKOUT_FILL | 'neutral';

export type JourneyWorkoutStatus = {
  /** Effective state; null means a past preview without saved history. */
  state: ExecutionState | null;
  tone: JourneyWorkoutTone;
  fill: string | null;
  label: string | null;
  checkmark: boolean;
  darkMarker: boolean;
  nextEligible: boolean;
  saved: boolean;
};

type StatusPresentation = Omit<JourneyWorkoutStatus, 'state' | 'saved' | 'label'> & {
  label: string | null;
};

const STATUS_PRESENTATION: Record<ExecutionState, StatusPresentation> = {
  scheduled: { tone: 'pending', fill: JOURNEY_WORKOUT_FILL.pending, label: 'TODAY', checkmark: false, darkMarker: true, nextEligible: true },
  future: { tone: 'pending', fill: JOURNEY_WORKOUT_FILL.pending, label: 'UPCOMING', checkmark: false, darkMarker: true, nextEligible: true },
  completed: { tone: 'completed', fill: JOURNEY_WORKOUT_FILL.completed, label: 'COMPLETED', checkmark: true, darkMarker: true, nextEligible: false },
  partial: { tone: 'partial', fill: JOURNEY_WORKOUT_FILL.partial, label: 'INCOMPLETE', checkmark: false, darkMarker: true, nextEligible: false },
  skipped: { tone: 'missed', fill: JOURNEY_WORKOUT_FILL.missed, label: 'MISSED', checkmark: false, darkMarker: true, nextEligible: false },
  past_unresolved: { tone: 'missed', fill: JOURNEY_WORKOUT_FILL.missed, label: 'CHECK-IN NEEDED', checkmark: false, darkMarker: true, nextEligible: false },
  unavailable: { tone: 'neutral', fill: null, label: 'UNAVAILABLE', checkmark: false, darkMarker: false, nextEligible: false },
};

const NEUTRAL_PAST_PREVIEW: StatusPresentation = { tone: 'neutral', fill: null, label: null, checkmark: false, darkMarker: false, nextEligible: false };

export type JourneyWorkoutStatusInput = {
  /** A saved/derived execution state. It always wins over date previews. */
  state?: ExecutionState;
  date: string;
  today: string;
  /** True when this workout is the next eligible stop. */
  isNext?: boolean;
};

/** Map an execution state (or an unsaved date preview) to its journey appearance. */
export function getJourneyWorkoutStatus({ state, date, today, isNext = false }: JourneyWorkoutStatusInput): JourneyWorkoutStatus {
  const effectiveState = state ?? (date < today ? null : date === today ? 'scheduled' : 'future');
  const presentation = effectiveState === null ? NEUTRAL_PAST_PREVIEW : STATUS_PRESENTATION[effectiveState];
  // nextEligible is true only for the pending states (scheduled/future), so this is the
  // single place where the gold highlight is applied; saved outcomes keep their own fill.
  const isPendingHighlight = isNext && presentation.nextEligible;
  return {
    state: effectiveState,
    ...presentation,
    fill: isPendingHighlight ? JOURNEY_WORKOUT_NEXT_FILL : presentation.fill,
    label: isNext && effectiveState === 'future' ? 'NEXT RUN' : presentation.label,
    saved: state !== undefined,
  };
}

export const journeyWorkoutStatus = getJourneyWorkoutStatus;

/** The earliest eligible (today/future pending) workout, independent of saved results on earlier stops. */
export function nextEligibleWorkoutId<T extends { id: string; date: string }>(
  workouts: readonly T[],
  states: Readonly<Record<string, ExecutionState>> | undefined,
  today: string,
): string | null {
  let next: T | null = null;
  for (const workout of workouts) {
    const status = getJourneyWorkoutStatus({ state: states?.[workout.id], date: workout.date, today });
    if (!status.nextEligible) continue;
    if (next === null || workout.date < next.date || (workout.date === next.date && workout.id < next.id)) next = workout;
  }
  return next?.id ?? null;
}
