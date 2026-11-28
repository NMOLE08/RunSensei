import { isDateOnly, type DateOnly } from '@/domain/calendar/dateOnly';
import type { NormalizedCoachingEvidence } from './evidence';
import { evaluateCoachingEvidence } from './evaluateEvidence';
import type { PaceCalibration, PacePrescription, PaceRange } from './coachingEngineContracts';
import { draftPacePolicy } from './coachingEngineContracts';

const POLICY_VERSION = draftPacePolicy.policyVersion;

export { draftPacePolicy } from './coachingEngineContracts';

// Named draft engineering multipliers. These are NOT reviewed coaching values.
const EASY_PACE_MULTIPLIER = draftPacePolicy.easyPaceMultiplier;
const STEADY_PACE_MULTIPLIER = draftPacePolicy.steadyPaceMultiplier;
const THRESHOLD_PACE_MULTIPLIER = draftPacePolicy.thresholdPaceMultiplier;
const INTERVAL_PACE_MULTIPLIER = draftPacePolicy.intervalPaceMultiplier;
const PACE_RANGE_SPREAD = draftPacePolicy.paceRangeSpread;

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

  let benchmarkSecondsPerKm: number | null = null;
  const paceRanges: PaceRange[] = [];

  if (calibrated && distanceValue !== null && secondsValue !== null) {
    benchmarkSecondsPerKm = (secondsValue * 1000) / distanceValue;
    paceRanges.push(makeRange('easy', benchmarkSecondsPerKm * EASY_PACE_MULTIPLIER));
    paceRanges.push(makeRange('steady', benchmarkSecondsPerKm * STEADY_PACE_MULTIPLIER));
    paceRanges.push(makeRange('threshold', benchmarkSecondsPerKm * THRESHOLD_PACE_MULTIPLIER));
    paceRanges.push(makeRange('interval', benchmarkSecondsPerKm * INTERVAL_PACE_MULTIPLIER));
  }

  const goalPaceRange =
    goalPaceSecondsPerKm !== null ? makeRange('goal', goalPaceSecondsPerKm) : null;

  const calibration: PaceCalibration = {
    state: calibrated ? 'calibrated' : 'unavailable',
    reasonCodes: calibrated ? ['calibrated_from_recent_performance'] : reasons,
    source: calibrated ? 'performance' : goalPaceSecondsPerKm !== null ? 'target_time' : 'none',
    performanceDate: perf.date,
    ageDays,
    policyVersion: POLICY_VERSION,
    reviewStatus: 'draft',
    releaseBlocked: true,
  };

  const state: PacePrescription['state'] = calibrated
    ? 'calibrated'
    : goalPaceSecondsPerKm !== null
      ? 'goal_pace_only'
      : 'unavailable';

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
    reasonCodes: calibrated ? [] : reasons,
    goalPaceRange,
  };
}
