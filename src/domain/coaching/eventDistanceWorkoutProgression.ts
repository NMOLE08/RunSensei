import type { EventDistanceSuccessorGoalFamily } from './eventDistanceSuccessorPolicy';

export type EventWorkoutRole = 'easy' | 'quality' | 'long';
export type RunnerWorkloadBaseline = Readonly<{ weeklyMinutes: number | null; longestSessionMinutes: number | null }>;

/**
 * Draft, distance-specific time prescriptions. These are deliberately separate
 * from the shared calendar and pace machinery. They require an exact coaching
 * review before any generated policy can be release-authorized.
 */
export function eventWorkoutMinutes(
  goal: EventDistanceSuccessorGoalFamily,
  role: EventWorkoutRole,
  week: number,
  totalWeeks: number,
  baseline: RunnerWorkloadBaseline | null,
): number {
  if (!Number.isInteger(week) || week < 1 || week > totalWeeks) throw new Error('Invalid event workout week');
  const index = week - 1;
  if (goal === '5k') return established5kMinutes(role, index, baseline);
  if (goal === '10k') return tenKMinutes(role, index, baseline);
  if (goal === 'half_marathon') return halfMarathonMinutes(role, index, totalWeeks, baseline);
  return marathonMinutes(role, index, totalWeeks, baseline);
}

function valueAt(values: readonly number[], index: number): number {
  const value = values[index];
  if (value === undefined) throw new Error('Unsupported distance-specific workout duration');
  return value;
}

function boundedOffset(value: number | null | undefined, reference: number, limit: number): number {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return 0;
  return Math.max(-limit, Math.min(limit, Math.round((value - reference) / 5) * 5));
}

function applyBaseline(minutes: number, role: EventWorkoutRole, baseline: RunnerWorkloadBaseline | null, reference: { easy: number; long: number }): number {
  if (role === 'quality') return minutes;
  const offset = role === 'long'
    ? boundedOffset(baseline?.longestSessionMinutes, reference.long, 10)
    : boundedOffset(baseline?.weeklyMinutes === null || baseline?.weeklyMinutes === undefined ? null : baseline.weeklyMinutes / 3, reference.easy, 5);
  return Math.max(role === 'long' ? 25 : 15, minutes + offset);
}

function established5kMinutes(role: EventWorkoutRole, index: number, baseline: RunnerWorkloadBaseline | null): number {
  // Modest endurance development with distinct short-run and quality work.
  const easy = [25, 30, 30, 25, 35, 35, 40, 30, 40, 35, 30, 20];
  const quality = [30, 35, 35, 30, 40, 40, 45, 35, 45, 40, 30, 20];
  const long = [35, 40, 45, 35, 45, 50, 55, 40, 55, 50, 40, 30];
  return applyBaseline(valueAt(role === 'long' ? long : role === 'quality' ? quality : easy, index), role, baseline, { easy: 25, long: 35 });
}

function tenKMinutes(role: EventWorkoutRole, index: number, baseline: RunnerWorkloadBaseline | null): number {
  // Adapted running-only durations from the conservative 10K candidate.
  // The source's intermediate time trials are represented here as lower-load
  // recovery weeks rather than silently becoming long quality sessions.
  const easy = [23, 26, 36, 28, 27, 26, 28, 24, 28, 28, 28, 14];
  const quality = [50, 55, 55, 35, 55, 60, 60, 40, 60, 55, 42, 30];
  const long = [40, 50, 50, 40, 60, 50, 60, 50, 60, 50, 40, 30];
  return applyBaseline(valueAt(role === 'long' ? long : role === 'quality' ? quality : easy, index), role, baseline, { easy: 23, long: 40 });
}

function halfMarathonMinutes(role: EventWorkoutRole, index: number, weeks: number, baseline: RunnerWorkloadBaseline | null): number {
  // Draft 14/16-week expansion of the conservative half-marathon sequence.
  // The long run grows through specific build weeks, then backs off in the
  // fourth-week recovery blocks and before the 21.0975 km event.
  const long14 = [40, 45, 50, 40, 60, 65, 75, 55, 85, 95, 110, 75, 60, 40];
  const long16 = [40, 45, 50, 40, 60, 65, 70, 55, 80, 90, 100, 75, 110, 120, 60, 40];
  const easy14 = [25, 30, 30, 20, 30, 35, 35, 25, 35, 40, 40, 25, 25, 20];
  const easy16 = [25, 30, 30, 20, 30, 35, 35, 25, 35, 40, 40, 25, 40, 40, 25, 20];
  const quality14 = [30, 30, 35, 25, 35, 40, 40, 30, 40, 45, 45, 30, 30, 20];
  const quality16 = [30, 30, 35, 25, 35, 40, 40, 30, 40, 45, 45, 30, 45, 45, 30, 20];
  if (weeks !== 14 && weeks !== 16) throw new Error('Unsupported half-marathon duration');
  const selected = role === 'long' ? weeks === 14 ? long14 : long16 : role === 'quality' ? weeks === 14 ? quality14 : quality16 : weeks === 14 ? easy14 : easy16;
  return applyBaseline(valueAt(selected, index), role, baseline, { easy: 25, long: 40 });
}

function marathonMinutes(role: EventWorkoutRole, index: number, weeks: number, baseline: RunnerWorkloadBaseline | null): number {
  // Existing conservative 18-week candidate, with a 16-week variant that
  // preserves build, cutback, peak, and taper order before the goal event.
  const long18 = [40, 50, 60, 45, 70, 80, 90, 60, 100, 110, 120, 90, 135, 150, 165, 75, 60, 40];
  const long16 = [40, 50, 60, 45, 70, 80, 90, 60, 100, 110, 120, 90, 135, 150, 75, 40];
  const easy18 = [30, 35, 30, 25, 30, 40, 40, 30, 45, 45, 45, 30, 45, 45, 45, 30, 25, 20];
  const easy16 = [30, 35, 30, 25, 30, 40, 40, 30, 45, 45, 45, 30, 45, 45, 25, 20];
  const quality18 = [20, 35, 30, 25, 40, 40, 40, 30, 40, 45, 45, 30, 40, 45, 45, 35, 25, 20];
  const quality16 = [20, 35, 30, 25, 40, 40, 40, 30, 40, 45, 45, 30, 40, 45, 25, 20];
  if (weeks !== 16 && weeks !== 18) throw new Error('Unsupported marathon duration');
  const selected = role === 'long' ? weeks === 16 ? long16 : long18 : role === 'quality' ? weeks === 16 ? quality16 : quality18 : weeks === 16 ? easy16 : easy18;
  return applyBaseline(valueAt(selected, index), role, baseline, { easy: 30, long: 40 });
}
