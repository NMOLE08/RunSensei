/** A provisional duration projection. This does not establish race readiness or authorize a workout policy. */
export const DISTANCE_PROJECTION_VERSION = 'distance-long-run.v0.1.0-draft';
export const FALLBACK_PACE_SECONDS_PER_KM = 480;
export const FIRST_RUN_WALK_MINUTES = 20;
export const BUILD_FACTOR = 1.08;
export const RECOVERY_FACTOR = 0.8;
export const TAPER_FACTOR = 0.75;
export const MAX_WEEKS = 400;

export type DistanceGoalMeters = 5_000 | 10_000 | 21_097.5 | 42_195;
export type DistanceWeekPhase = 'build' | 'recovery' | 'maintenance' | 'taper' | 'event';
export type DistanceProjectionWeek = Readonly<{ week: number; phase: DistanceWeekPhase; longRunMinutes: number | null }>;
export type DistanceLongRunProjection = Readonly<{
  goalDistanceMeters: DistanceGoalMeters;
  targetMinutes: number;
  paceSecondsPerKm: number;
  paceSource: 'available_evidence' | 'projection_fallback';
  baselineMinutes: number;
  baselineSource: 'observed_longest_run' | 'comfort_longest_blend' | 'prescribed_run_walk';
  targetReachedWeek: number;
  estimatedWeeks: number;
  weeks: readonly DistanceProjectionWeek[];
  policyVersion: typeof DISTANCE_PROJECTION_VERSION;
  releaseBlocked: true;
}>;

export function projectDistanceLongRuns(input: {
  goalDistanceMeters: DistanceGoalMeters;
  observedLongestRunMinutes: number | null;
  /** Current repeatable running duration; used only with a credible longest session. */
  comfortableRunMinutes?: number | null;
  easyPaceSecondsPerKm: number | null;
  scheduledWeeks?: number;
}): DistanceLongRunProjection {
  if (!input || !([5_000, 10_000, 21_097.5, 42_195] as number[]).includes(input.goalDistanceMeters)) throw new Error('Invalid goal distance');
  if (input.observedLongestRunMinutes !== null && (!Number.isFinite(input.observedLongestRunMinutes) || input.observedLongestRunMinutes < 1)) throw new Error('Invalid longest run');
  if (input.comfortableRunMinutes != null && (!Number.isFinite(input.comfortableRunMinutes) || input.comfortableRunMinutes < 1)) throw new Error('Invalid comfortable run');
  if (input.easyPaceSecondsPerKm !== null && (!Number.isFinite(input.easyPaceSecondsPerKm) || input.easyPaceSecondsPerKm <= 0)) throw new Error('Invalid easy pace');
  const blended = input.observedLongestRunMinutes !== null && input.comfortableRunMinutes != null;
  const baseline = blended
    ? firstLongRunFromCapacity(input.comfortableRunMinutes!, input.observedLongestRunMinutes!)
    : input.observedLongestRunMinutes ?? FIRST_RUN_WALK_MINUTES;
  const pace = input.easyPaceSecondsPerKm ?? FALLBACK_PACE_SECONDS_PER_KM;
  const targetMinutes = input.goalDistanceMeters * pace / 60_000;
  const build = (delayWeeks: number) => {
    const weeks: DistanceProjectionWeek[] = [];
    let peak = baseline;
    let builds = 0;
    let targetReachedWeek: number | null = null;
    for (let week = 1; week <= MAX_WEEKS - 2; week += 1) {
      const recovery = week % 4 === 0;
      if (week <= delayWeeks) {
        weeks.push({ week, phase: recovery ? 'recovery' : 'maintenance', longRunMinutes: Math.max(1, Math.round(baseline * (recovery ? RECOVERY_FACTOR : 1))) });
      } else if (recovery) {
        weeks.push({ week, phase: 'recovery', longRunMinutes: Math.max(1, Math.round(peak * RECOVERY_FACTOR)) });
      } else {
        if (builds > 0) peak *= BUILD_FACTOR;
        builds += 1;
        const reached = peak >= targetMinutes;
        weeks.push({ week, phase: 'build', longRunMinutes: reached ? Math.max(Math.ceil(targetMinutes), Math.round(peak)) : Math.round(peak) });
        if (reached) { targetReachedWeek = week; break; }
      }
    }
    return { weeks, peak, targetReachedWeek };
  };
  const natural = build(0);
  if (natural.targetReachedWeek === null) throw new Error('Projection exceeds supported planning horizon');
  const naturalWeeks = natural.weeks.length + 2;
  if (input.scheduledWeeks !== undefined && (!Number.isInteger(input.scheduledWeeks) || input.scheduledWeeks > MAX_WEEKS)) throw new Error('Invalid scheduled weeks');
  if (input.scheduledWeeks !== undefined && input.scheduledWeeks < naturalWeeks) throw new Error('Insufficient lead time');
  const scheduled = input.scheduledWeeks ?? naturalWeeks;
  let result = natural;
  for (let delay = scheduled - naturalWeeks; delay > 0; delay -= 1) {
    const candidate = build(delay);
    if (candidate.targetReachedWeek !== null && candidate.targetReachedWeek <= scheduled - 2) { result = candidate; break; }
  }
  const { weeks, peak } = result;
  const targetReachedWeek = result.targetReachedWeek!;
  while (weeks.length < scheduled - 2) {
    const week = weeks.length + 1;
    const recovery = week % 4 === 0;
    weeks.push({ week, phase: recovery ? 'recovery' : 'maintenance', longRunMinutes: Math.round(peak * (recovery ? RECOVERY_FACTOR : 1)) });
  }
  weeks.push({ week: weeks.length + 1, phase: 'taper', longRunMinutes: Math.round(peak * TAPER_FACTOR) });
  weeks.push({ week: weeks.length + 1, phase: 'event', longRunMinutes: null });
  return {
    goalDistanceMeters: input.goalDistanceMeters,
    targetMinutes,
    paceSecondsPerKm: pace,
    paceSource: input.easyPaceSecondsPerKm === null ? 'projection_fallback' : 'available_evidence',
    baselineMinutes: baseline,
    baselineSource: input.observedLongestRunMinutes === null ? 'prescribed_run_walk' : blended ? 'comfort_longest_blend' : 'observed_longest_run',
    targetReachedWeek,
    estimatedWeeks: weeks.length,
    weeks,
    policyVersion: DISTANCE_PROJECTION_VERSION,
    releaseBlocked: true,
  };
}

/** A conservative opening target: geometric middle, capped at 25% above repeatable comfort. */
export function firstLongRunFromCapacity(comfortableMinutes: number, longestMinutes: number): number {
  if (!Number.isFinite(comfortableMinutes) || comfortableMinutes < 1 || !Number.isFinite(longestMinutes) || longestMinutes < 1) {
    throw new Error('Invalid running capacity');
  }
  if (comfortableMinutes >= longestMinutes) return Math.round(longestMinutes);
  return Math.max(Math.round(comfortableMinutes), Math.min(Math.round(longestMinutes), Math.round(Math.min(
    Math.sqrt(comfortableMinutes * longestMinutes), comfortableMinutes * 1.25,
  ))));
}
