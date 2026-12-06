import { isDateOnly, type DateOnly } from '@/domain/calendar/dateOnly';
import type { NormalizedCoachingEvidence } from './evidence';
import { evaluateCoachingEvidence } from './evaluateEvidence';
import type { PaceCalibration, PaceCalibrationConfidence, PaceCalibrationSource, PacePrescription, PaceRange } from './coachingEngineContracts';
import { draftPacePolicy } from './coachingEngineContracts';

const POLICY_VERSION = draftPacePolicy.policyVersion;

export { draftPacePolicy } from './coachingEngineContracts';

// Named draft engineering multipliers. These are NOT reviewed coaching values.
const EASY_PACE_MULTIPLIER = draftPacePolicy.easyPaceMultiplier;
const STEADY_PACE_MULTIPLIER = draftPacePolicy.steadyPaceMultiplier;
const THRESHOLD_PACE_MULTIPLIER = draftPacePolicy.thresholdPaceMultiplier;
const INTERVAL_PACE_MULTIPLIER = draftPacePolicy.intervalPaceMultiplier;
const PACE_RANGE_SPREAD = draftPacePolicy.paceRangeSpread;
const AGGREGATE_MINIMUM_SECONDS_PER_KM = draftPacePolicy.aggregateMinimumSecondsPerKm;
const AGGREGATE_MAXIMUM_SECONDS_PER_KM = draftPacePolicy.aggregateMaximumSecondsPerKm;

// The onboarding weekly aggregate is an average of all reported running, not a
// race benchmark. It is treated as an easy-effort anchor while retaining the
// draft policy's relative band multipliers. This is deliberately lower
// confidence and is never used when reliable performance evidence exists.
const AGGREGATE_STEADY_RATIO = STEADY_PACE_MULTIPLIER / EASY_PACE_MULTIPLIER;
const AGGREGATE_THRESHOLD_RATIO = THRESHOLD_PACE_MULTIPLIER / EASY_PACE_MULTIPLIER;
const AGGREGATE_INTERVAL_RATIO = INTERVAL_PACE_MULTIPLIER / EASY_PACE_MULTIPLIER;

function calendarDaysBetween(start: DateOnly, end: DateOnly): number {
  const [y1, m1, d1] = start.split('-').map(Number);
  const [y2, m2, d2] = end.split('-').map(Number);
  const startMs = Date.UTC(y1, m1 - 1, d1);
  const endMs = Date.UTC(y2, m2 - 1, d2);
  return Math.round((endMs - startMs) / (24 * 60 * 60 * 1000));
}

function makeRange(label: string, centerSecondsPerKm: number): PaceRange {
  // minSecondsPerKm is the faster (lower) bound; maxSecondsPerKm is the slower (higher) bound.
  const minSecondsPerKm = Math.round(centerSecondsPerKm * (1 - PACE_RANGE_SPREAD));
  const maxSecondsPerKm = Math.round(centerSecondsPerKm * (1 + PACE_RANGE_SPREAD));
  return {
    label,
    description: null,
    minSecondsPerKm,
    maxSecondsPerKm,
  };
}

/** Measured easy efforts update future guidance without pretending they were race results. */
export function prescriptionFromCompletedEasyRuns(easySecondsPerKm: number, previous: PacePrescription): PacePrescription {
  if (!Number.isFinite(easySecondsPerKm) || easySecondsPerKm <= 0) throw new Error('Invalid completed easy-run pace');
  const paceRanges = [
    makeRange('easy', easySecondsPerKm),
    makeRange('steady', easySecondsPerKm * AGGREGATE_STEADY_RATIO),
    makeRange('threshold', easySecondsPerKm * AGGREGATE_THRESHOLD_RATIO),
    makeRange('interval', easySecondsPerKm * AGGREGATE_INTERVAL_RATIO),
  ];
  return {
    ...previous,
    state: 'estimated',
    benchmarkSecondsPerKm: easySecondsPerKm,
    paceRanges,
    calibration: {
      state: 'estimated', reasonCodes: ['estimated_from_completed_easy_runs'],
      source: 'completed_easy_runs', confidence: 'reliable', performanceDate: null,
      ageDays: null, policyVersion: POLICY_VERSION, reviewStatus: 'draft', releaseBlocked: true,
    },
    reasonCodes: [],
  };
}

export function calculatePacePrescription(input: {
  evidence: NormalizedCoachingEvidence;
  targetTimeSeconds: number | null;
  targetDistanceMeters: number | null;
  evaluationDate: DateOnly;
}): PacePrescription {
  const { evidence, targetTimeSeconds, targetDistanceMeters, evaluationDate } = input;

  const goalPaceSecondsPerKm =
    typeof targetTimeSeconds === 'number' &&
    targetTimeSeconds > 0 &&
    typeof targetDistanceMeters === 'number' &&
    targetDistanceMeters > 0
      ? (targetTimeSeconds * 1000) / targetDistanceMeters
      : null;

  const evalOk = evaluateCoachingEvidence(evidence).state === 'usable_for_research';

  const perf = evidence.performance;
  const distanceFact = perf.distanceMeters;
  const secondsFact = perf.seconds;
  const bothAvailable = distanceFact.state === 'available' && secondsFact.state === 'available';
  const distanceValue = bothAvailable ? distanceFact.value : null;
  const secondsValue = bothAvailable ? secondsFact.value : null;

  const qualityReliable = perf.quality === 'reliable';
  const kindOk = perf.kind === 'race' || perf.kind === 'time_trial';
  const effortOk = perf.effort === 'hard' || perf.effort === 'all_out';

  const dateValid = perf.date !== null && isDateOnly(perf.date);
  let ageDays: number | null = null;
  let dateFresh = false;
  if (dateValid && perf.date !== null) {
    ageDays = calendarDaysBetween(perf.date, evaluationDate);
    dateFresh = ageDays >= 0 && ageDays <= draftPacePolicy.freshnessDays;
  }

  const valuesPositive =
    distanceValue !== null &&
    secondsValue !== null &&
    distanceValue > 0 &&
    secondsValue > 0;

  const calibrated =
    evalOk &&
    bothAvailable &&
    valuesPositive &&
    qualityReliable &&
    kindOk &&
    effortOk &&
    dateValid &&
    dateFresh;

  const reasons: string[] = [];
  if (!evalOk) reasons.push('evidence_not_usable_for_research');
  if (!bothAvailable) reasons.push('performance_measurement_missing');
  if (!valuesPositive) reasons.push('performance_values_not_positive');
  if (!qualityReliable) reasons.push('performance_quality_not_reliable');
  if (!kindOk) reasons.push('performance_kind_not_race_or_time_trial');
  if (!effortOk) reasons.push('performance_effort_not_hard_or_all_out');
  if (!dateValid) reasons.push('performance_date_invalid');
  if (dateValid && !dateFresh) reasons.push('performance_date_stale_or_future');

  // Lower-confidence fallback: weekly aggregate = weeklyMinutes * 60 / weeklyDistanceKm.
  // Distance is already normalized to meters by normalizeCoachingEvidence, so miles
  // and kilometres use the same formula. Target time is never used as calibration.
  const weeklyMinutesFact = evidence.weeklyMinutes;
  const weeklyDistanceFact = evidence.weeklyDistance;
  const paceFromFacts = (
    minutes: typeof evidence.weeklyMinutes,
    distance: typeof evidence.weeklyDistance,
  ): number | null => {
    if (!evalOk || minutes.state !== 'available' || distance.state !== 'available') return null;
    if (!Number.isFinite(minutes.value) || minutes.value <= 0 || !Number.isFinite(distance.value.meters) || distance.value.meters <= 0) return null;
    const secondsPerKm = (minutes.value * 60 * 1000) / distance.value.meters;
    return Number.isFinite(secondsPerKm)
      && secondsPerKm >= AGGREGATE_MINIMUM_SECONDS_PER_KM
      && secondsPerKm <= AGGREGATE_MAXIMUM_SECONDS_PER_KM
      ? secondsPerKm
      : null;
  };
  const weeklyBaselineSecondsPerKm = paceFromFacts(weeklyMinutesFact, weeklyDistanceFact);
  const longestSessionBaselineSecondsPerKm = weeklyBaselineSecondsPerKm === null
    ? paceFromFacts(evidence.longestMinutes, evidence.longestDistance)
    : null;
  const estimatedBaselineSecondsPerKm = weeklyBaselineSecondsPerKm ?? longestSessionBaselineSecondsPerKm;
  const estimatedSource: PaceCalibrationSource = weeklyBaselineSecondsPerKm !== null
    ? 'onboarding_aggregate'
    : longestSessionBaselineSecondsPerKm !== null
      ? 'onboarding_longest_session'
      : 'none';

  let benchmarkSecondsPerKm: number | null = null;
  const paceRanges: PaceRange[] = [];
  let state: PacePrescription['state'] = 'unavailable';
  let calibrationState: PaceCalibration['state'] = 'unavailable';
  let calibrationSource: PaceCalibrationSource = goalPaceSecondsPerKm !== null ? 'target_time' : 'none';
  let calibrationConfidence: PaceCalibrationConfidence = 'unavailable';
  let reasonCodes: string[] = reasons;

  if (calibrated && distanceValue !== null && secondsValue !== null) {
    benchmarkSecondsPerKm = (secondsValue * 1000) / distanceValue;
    paceRanges.push(makeRange('easy', benchmarkSecondsPerKm * EASY_PACE_MULTIPLIER));
    paceRanges.push(makeRange('steady', benchmarkSecondsPerKm * STEADY_PACE_MULTIPLIER));
    paceRanges.push(makeRange('threshold', benchmarkSecondsPerKm * THRESHOLD_PACE_MULTIPLIER));
    paceRanges.push(makeRange('interval', benchmarkSecondsPerKm * INTERVAL_PACE_MULTIPLIER));
    state = 'calibrated';
    calibrationState = 'calibrated';
    calibrationSource = 'performance';
    calibrationConfidence = 'reliable';
    reasonCodes = ['calibrated_from_recent_performance'];
  } else if (estimatedBaselineSecondsPerKm !== null) {
    benchmarkSecondsPerKm = estimatedBaselineSecondsPerKm;
    paceRanges.push(makeRange('easy', estimatedBaselineSecondsPerKm));
    paceRanges.push(makeRange('steady', estimatedBaselineSecondsPerKm * AGGREGATE_STEADY_RATIO));
    paceRanges.push(makeRange('threshold', estimatedBaselineSecondsPerKm * AGGREGATE_THRESHOLD_RATIO));
    paceRanges.push(makeRange('interval', estimatedBaselineSecondsPerKm * AGGREGATE_INTERVAL_RATIO));
    state = 'estimated';
    calibrationState = 'estimated';
    calibrationSource = estimatedSource;
    calibrationConfidence = 'estimated';
    reasonCodes = [estimatedSource === 'onboarding_aggregate'
      ? 'estimated_from_onboarding_weekly_aggregate'
      : 'estimated_from_onboarding_longest_session'];
    if (evidence.context.runningStyle === 'run_walk' || evidence.context.runningStyle === 'walking_only') {
      reasonCodes = [...reasonCodes, 'weekly_aggregate_includes_run_walk_or_mixed_evidence'];
    }
  } else if (goalPaceSecondsPerKm !== null) {
    state = 'goal_pace_only';
  }

  const goalPaceRange =
    goalPaceSecondsPerKm !== null ? makeRange('goal', goalPaceSecondsPerKm) : null;

  const calibration: PaceCalibration = {
    state: calibrationState,
    reasonCodes,
    source: calibrationSource,
    confidence: calibrationConfidence,
    performanceDate: perf.date,
    ageDays,
    policyVersion: POLICY_VERSION,
    reviewStatus: 'draft',
    releaseBlocked: true,
  };

  return {
    state,
    policyVersion: POLICY_VERSION,
    reviewStatus: 'draft',
    releaseBlocked: true,
    draftOnly: true,
    notForProduction: true,
    benchmarkSecondsPerKm,
    paceRanges,
    calibration,
    goalPaceSecondsPerKm,
    // Top-level reasons are blockers only; calibration carries its own source metadata.
    reasonCodes: calibrationState === 'unavailable' ? reasons : [],
    goalPaceRange,
  };
}
