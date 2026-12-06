/**
 * Draft, research-only 10K long-run projection.
 *
 * Pure module: no I/O, no clock, no imports, no integration with the app
 * generator, database, or coach packets. Nothing here authorizes publication.
 *
 * The projection only models long-run duration. It is not event readiness, a
 * prescription, or an authored plan: reaching the 10 km duration target means
 * the projected long run covers the goal distance at the pace used here.
 */

export const TEN_K_KM = 10;
export const FALLBACK_EASY_PACE_SECONDS_PER_KM = 480;
export const BUILD_GROWTH_FACTOR = 1.08;
export const RECOVERY_EVERY_WEEKS = 4;
export const RECOVERY_FACTOR = 0.8;
export const TAPER_FACTOR = 0.75;
/** Absolute safety ceiling; the per-input limit is derived from the target. */
export const MAX_PROJECTION_WEEKS = 400;
export const PROJECTION_POLICY_VERSION = 'ten-k.long-run.v0.1.0.draft';

export const tenKLongRunProjectionPolicy = Object.freeze({
  targetKm: TEN_K_KM,
  buildGrowthFactor: BUILD_GROWTH_FACTOR,
  recoveryEveryWeeks: RECOVERY_EVERY_WEEKS,
  recoveryFactor: RECOVERY_FACTOR,
  taperFactor: TAPER_FACTOR,
  fallbackEasyPaceSecondsPerKm: FALLBACK_EASY_PACE_SECONDS_PER_KM,
  maxProjectionWeeks: MAX_PROJECTION_WEEKS,
  policyVersion: PROJECTION_POLICY_VERSION,
  reviewStatus: 'draft' as const,
  releaseBlocked: true as const,
  draftOnly: true as const,
  notForProduction: true as const,
});

export type TenKLongRunPhase = 'build' | 'recovery' | 'maintenance' | 'taper' | 'event';

export type TenKPaceSource = 'available_easy_pace' | 'projection_fallback_480';

export interface TenKLongRunProjectionInput {
  /**
   * Positive recent longest-session duration in minutes. Required: a missing
   * or nonpositive baseline is rejected rather than invented or replaced by a
   * walk/run placeholder.
   */
  recentLongestSessionMinutes: number;
  /**
   * Evidence-derived easy pace in seconds/km. Only null/undefined mean "absent", in
   * which case 480 sec/km is used strictly as a projection fallback and the
   * source is exposed on the result.
   */
  easyPaceSecondsPerKm?: number | null;
  /** Optional fixed-event horizon. Extra weeks hold the reached peak. */
  scheduledWeeks?: number;
}

export interface TenKLongRunWeek {
  week: number;
  phase: TenKLongRunPhase;
  /** Null only for the goal-event week. */
  longRunMinutes: number | null;
}

export interface TenKLongRunProjection {
  weeks: readonly TenKLongRunWeek[];
  targetKm: typeof TEN_K_KM;
  /** 10 km * paceMinutesPerKm, using the exposed paceSecondsPerKm. */
  targetMinutes: number;
  /** Total projected weeks, including the taper and goal-event week. */
  estimatedWeeks: number;
  assumptions: readonly string[];
  paceSource: TenKPaceSource;
  /** Seconds/km actually used to derive targetMinutes. */
  paceSecondsPerKm: number;
  /** First build peak at or above targetMinutes. */
  peakLongRunMinutes: number;
  /** 1-based week of that first peak; null only if the safety ceiling was hit. */
  targetReachedWeek: number | null;
  policyVersion: string;
  reviewStatus: 'draft';
  releaseBlocked: true;
  draftOnly: true;
  notForProduction: true;
  researchOnly: true;
  productionEligible: false;
}

function invalid(field: string): never {
  throw new Error(`Invalid ${field}`);
}

function validateBaseline(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    invalid('recentLongestSessionMinutes');
  }
  // Work in whole minutes. Rounding is never used to inflate the baseline.
  return Math.max(1, Math.round(value));
}

function validatePace(value: number | null | undefined): { secondsPerKm: number; source: TenKPaceSource } {
  if (value === null || value === undefined) {
    return { secondsPerKm: FALLBACK_EASY_PACE_SECONDS_PER_KM, source: 'projection_fallback_480' };
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    invalid('easyPaceSecondsPerKm');
  }
  return { secondsPerKm: value, source: 'available_easy_pace' };
}

function growBuildPeak(peakMinutes: number): number {
  // Compound from the previous build peak, recovery or not. Keeping the peak
  // fractional internally means there is no one-minute guard to turn a tiny
  // step into an artificial >8% jump; only displayed minutes are rounded.
  return peakMinutes * BUILD_GROWTH_FACTOR;
}

/**
 * Build a week-by-week draft long-run projection towards a 10 km duration goal.
 *
 * - Week 1 is the positive recent longest session; every later build week
 *   compounds by 8% from the previous build peak, including the build week
 *   immediately after a recovery week. The peak stays fractional internally;
 *   only the displayed whole minutes are rounded.
 * - Every fourth pre-taper week is a recovery at 80% of the current peak. It
 *   lowers only that week's long run, never the underlying peak.
 * - The first unrounded build peak at or above the 10 km * pace duration is
 *   followed by one taper week at 75% of that peak and then the goal-event
 *   week, whose longRunMinutes is null.
 */
export function computeTenKLongRunProjection(input: TenKLongRunProjectionInput): TenKLongRunProjection {
  if (input === null || typeof input !== 'object') invalid('projection input');

  const baseline = validateBaseline(input.recentLongestSessionMinutes);
  const { secondsPerKm, source } = validatePace(input.easyPaceSecondsPerKm);
  const targetMinutes = TEN_K_KM * (secondsPerKm / 60);

  // Two build weeks per target minute remains a safe ceiling even for a tiny
  // baseline and a very slow measured pace.
  const weekLimit = Math.min(MAX_PROJECTION_WEEKS, Math.max(80, Math.ceil(targetMinutes) * 2 + 8));
  const weeks: TenKLongRunWeek[] = [];
  let peak = baseline;
  let targetReachedWeek: number | null = null;

  for (let week = 1; week <= weekLimit; week += 1) {
    if (week % RECOVERY_EVERY_WEEKS === 0) {
      weeks.push({ week, phase: 'recovery', longRunMinutes: Math.round(peak * RECOVERY_FACTOR) });
      continue;
    }

    if (week !== 1) peak = growBuildPeak(peak);
    weeks.push({ week, phase: 'build', longRunMinutes: Math.round(peak) });

    if (peak >= targetMinutes) {
      targetReachedWeek = week;
      break;
    }
  }

  if (targetReachedWeek !== null) {
    if (input.scheduledWeeks !== undefined) {
      if (!Number.isInteger(input.scheduledWeeks) || input.scheduledWeeks < weeks.length + 2 || input.scheduledWeeks > MAX_PROJECTION_WEEKS) {
        invalid('scheduledWeeks');
      }
      while (weeks.length < input.scheduledWeeks - 2) {
        const week = weeks.length + 1;
        const recovery = week % RECOVERY_EVERY_WEEKS === 0;
        weeks.push({ week, phase: recovery ? 'recovery' : 'maintenance', longRunMinutes: Math.round(peak * (recovery ? RECOVERY_FACTOR : 1)) });
      }
    }
    weeks.push({
      week: weeks.length + 1,
      phase: 'taper',
      longRunMinutes: Math.round(peak * TAPER_FACTOR),
    });
    weeks.push({ week: weeks.length + 1, phase: 'event', longRunMinutes: null });
  }

  return {
    weeks,
    targetKm: TEN_K_KM,
    targetMinutes,
    estimatedWeeks: weeks.length,
    assumptions: [
      'baseline_from_positive_recent_longest_session_minutes',
      'build_growth_1_08_compounds_from_previous_build_peak_including_after_recovery',
      'long_run_whole_minutes_rounded_for_display_only',
      `recovery_every_${RECOVERY_EVERY_WEEKS}th_pre_taper_week_at_80_percent_of_current_peak`,
      'target_threshold_uses_unrounded_peak',
      'one_taper_at_75_percent_of_first_target_peak_then_10k_goal_event',
      source === 'available_easy_pace'
        ? 'target_duration_from_available_easy_pace'
        : 'easy_pace_absent_480_seconds_per_km_used_strictly_as_projection_fallback',
    ],
    paceSource: source,
    paceSecondsPerKm: secondsPerKm,
    peakLongRunMinutes: Math.round(peak),
    targetReachedWeek,
    policyVersion: PROJECTION_POLICY_VERSION,
    reviewStatus: 'draft',
    releaseBlocked: true,
    draftOnly: true,
    notForProduction: true,
    researchOnly: true,
    productionEligible: false,
  };
}
