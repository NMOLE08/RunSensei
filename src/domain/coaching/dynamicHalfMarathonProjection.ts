/**
 * Draft, research-only 21K (half marathon) long-run projection.
 * Pure module: no I/O, no clock, no external dependencies.
 *
 * Reaching the 21.0975 km long-run distance only projects *distance coverage*.
 * It is not event readiness: readiness needs coach review of pace, recovery,
 * and the rest of the plan. Hence `distanceCoverageWeek`, not a readiness flag.
 */

export const HALF_MARATHON_KM = 21.0975;
export const MAX_PROJECTION_WEEKS = 80;
export const MAX_LONG_RUN_MINUTES = 150;
export const PROJECTION_POLICY_VERSION = 'dynamic-half-marathon.long-run.v0.1.0.draft';

export type ProjectionStatus = 'coverage_projected' | 'pace_unknown' | 'plateau';

export interface DynamicHalfMarathonProjectionInput {
  /** Null (or zero) means no established long run: start from walk/run. */
  longestMinutes: number | null;
  /** Null means pace is unknown: no numerical distance can be derived. */
  paceSecondsPerKm: number | null;
  /** Null means no fixed event date is known. */
  fixedEventWeeks: number | null;
}

export type ProjectionPhase = "walk-run" | "build" | "cutback";

export interface ProjectedWeek {
  week: number;
  phase: ProjectionPhase;
  longRunMinutes: number;
  longRunKilometers: number | null;
}

export interface DynamicHalfMarathonProjection {
  weeks: ProjectedWeek[];
  /** Week of first projected 21.0975 km coverage; never an event-readiness claim. */
  distanceCoverageWeek: number | null;
  status: ProjectionStatus;
  /** True only when both a fixed date and a coverage week are known. */
  fixedEventBeforeCoverage: boolean;
  reasonCodes: readonly string[];
  policyVersion: string;
  researchOnly: true;
  productionEligible: false;
}

const WALK_RUN_WEEKS = 4;
const WALK_RUN_START_MINUTES = 20;
const WALK_RUN_GROWTH_MINUTES = 5;
const WALK_RUN_END_MINUTES = WALK_RUN_START_MINUTES + WALK_RUN_WEEKS * WALK_RUN_GROWTH_MINUTES;

const BUILD_GROWTH_MINUTES = 5;
const CUTBACK_EVERY_WEEKS = 4;
const CUTBACK_FACTOR = 0.75;

function invalid(field: string): never {
  throw new Error(`Invalid ${field}`);
}

function validateLongestMinutes(value: number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) invalid('longestMinutes');
  return Math.floor(value);
}

function validatePace(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) invalid('paceSecondsPerKm');
  return value;
}

function validateFixedEventWeeks(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) invalid('fixedEventWeeks');
  return value;
}

/**
 * Build a draft week-by-week long-run projection.
 *
 * - A zero, null, or missing longest run starts with a walk/run block.
 * - After that, long minutes grow each week, with every fourth build week
 *   acting as a cutback (reduced volume). A cutback never erases the
 *   accumulated build: `peakBuildMinutes` is tracked separately, and the week
 *   after a cutback resumes from that peak plus five minutes.
 * - Long runs are capped at 150 minutes and the projection at 80 weeks.
 * - Kilometers are derived only when a valid pace is supplied; without pace
 *   there is no numerical distance and no coverage week.
 */
export function computeDynamicHalfMarathonProjection(
  input: DynamicHalfMarathonProjectionInput,
): DynamicHalfMarathonProjection {
  if (input === null || typeof input !== 'object') invalid('projection input');

  const longest = validateLongestMinutes(input.longestMinutes);
  const pace = validatePace(input.paceSecondsPerKm);
  const fixedEventWeeks = validateFixedEventWeeks(input.fixedEventWeeks);
  const startsFromZero = longest === 0;

  const buildBaseMinutes = Math.min(
    MAX_LONG_RUN_MINUTES,
    startsFromZero ? WALK_RUN_END_MINUTES : longest,
  );
  const weeks: ProjectedWeek[] = [];
  let distanceCoverageWeek: number | null = null;
  let status: ProjectionStatus = pace === null ? 'pace_unknown' : 'plateau';
  let peakBuildMinutes = buildBaseMinutes;

  for (let week = 1; week <= MAX_PROJECTION_WEEKS; week++) {
    let longRunMinutes: number;
    let phase: ProjectionPhase;

    if (startsFromZero && week <= WALK_RUN_WEEKS) {
      longRunMinutes = WALK_RUN_START_MINUTES + (week - 1) * WALK_RUN_GROWTH_MINUTES;
      phase = 'walk-run';
      peakBuildMinutes = Math.max(peakBuildMinutes, longRunMinutes);
    } else {
      const buildWeek = week - (startsFromZero ? WALK_RUN_WEEKS : 0);

      if (buildWeek === 1) {
        longRunMinutes = buildBaseMinutes;
        phase = 'build';
      } else if (buildWeek % CUTBACK_EVERY_WEEKS === 0) {
        longRunMinutes = Math.max(
          buildBaseMinutes,
          Math.floor(peakBuildMinutes * CUTBACK_FACTOR),
        );
        phase = 'cutback';
      } else {
        longRunMinutes = Math.min(
          MAX_LONG_RUN_MINUTES,
          peakBuildMinutes + BUILD_GROWTH_MINUTES,
        );
        phase = 'build';
      }

      // A cutback is a recovery week, not a loss of accumulated build.
      if (phase !== 'cutback') peakBuildMinutes = Math.max(peakBuildMinutes, longRunMinutes);
    }

    const longRunKilometers = pace === null ? null : (longRunMinutes * 60) / pace;
    weeks.push({ week, phase, longRunMinutes, longRunKilometers });

    if (longRunKilometers !== null && longRunKilometers >= HALF_MARATHON_KM) {
      distanceCoverageWeek = week;
      status = 'coverage_projected';
      break;
    }

    // Once the long-run cap is reached, no further progression is possible.
    if (longRunMinutes >= MAX_LONG_RUN_MINUTES) break;
  }

  const fixedEventBeforeCoverage =
    fixedEventWeeks !== null &&
    distanceCoverageWeek !== null &&
    fixedEventWeeks < distanceCoverageWeek;

  return {
    weeks,
    distanceCoverageWeek,
    status,
    fixedEventBeforeCoverage,
    reasonCodes: fixedEventBeforeCoverage ? ['fixed_event_before_coverage'] : [],
    policyVersion: PROJECTION_POLICY_VERSION,
    researchOnly: true,
    productionEligible: false,
  };
}
