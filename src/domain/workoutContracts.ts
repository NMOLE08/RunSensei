/**
 * Shared pure TypeScript contracts for workload plans, pace/intensity prescriptions,
 * and structured quality workouts. These are draft/review-candidate artifacts and
 * release-blocked until exact-version coaching authorization exists.
 *
 * Do not touch: assessment fingerprints, GPS, persistence, onboarding fields,
 * or existing plan generators.
 */

import type { DateOnly } from '@/domain/calendar/dateOnly';

/** Workload plan: duration, weekly session roles, required vs recommended, frequency. */
export type WorkloadPlan = Readonly<{
  goalFamily: '5k' | '10k' | 'half_marathon' | 'marathon';
  objective: 'finish' | 'improve_performance';
  pathway: string;
  weeks: number;
  weeklyRoles: readonly ('easy' | 'quality' | 'long')[];
  requiredSessions: readonly {
    code: string;
    role: 'easy' | 'long' | 'quality';
    description: string;
  }[];
  recommendedSessions: readonly {
    code: string;
    role: 'quality';
    description: string;
  }[];
  recoveryWeeks: readonly number[];
  taperWeeks: readonly number[];
  frequency: Readonly<{
    minRunDays: number;
    recommendedRunDays: number;
    availableDays: readonly number[];
  }>;
}>;

/** Norwegian 4x4 work interval unit. */
export type Norwegian4x4WorkInterval = Readonly<{
  kind: 'work';
  seconds: number; // 240 seconds = 4 minutes
  instruction: string;
  effort: string;
}>;

/** Norwegian 4x4 active recovery unit. */
export type Norwegian4x4RecoveryInterval = Readonly<{
  kind: 'recovery';
  seconds: number; // 180 seconds = 3 minutes
  instruction: string;
  effort: string;
}>;

/** Norwegian 4x4 warm-up unit. */
export type Norwegian4x4Warmup = Readonly<{
  kind: 'warmup';
  seconds: number; // 600 seconds = 10 minutes
  instruction: string;
  effort: string;
}>;

/** Norwegian 4x4 cool-down unit. */
export type Norwegian4x4Cooldown = Readonly<{
  kind: 'cooldown';
  seconds: number; // 600 seconds = 10 minutes
  instruction: string;
  effort: string;
}>;

/** Full Norwegian 4x4 structured workout steps.
 * Warm-up + 4 x 4-minute work intervals + exactly 3 x 3-minute active recoveries + cool-down.
 * Do not wire into distance plans yet.
 */
export type Norwegian4x4Structure = Readonly<{
  warmup: Norwegian4x4Warmup;
  workIntervals: Readonly<{
    kind: 'repeat';
    count: 4;
    intervalSeconds: 240; // 4 minutes
    recoverySeconds: 180; // 3 minutes active recovery
    work: Norwegian4x4WorkInterval;
    recovery: Norwegian4x4RecoveryInterval;
  }>;
  cooldown: Norwegian4x4Cooldown;
  totalSeconds: number;
}>;

/** Default Norwegian 4x4 workout conforming to the contract. */
export const defaultNorwegian4x4Structure: Norwegian4x4Structure = {
  warmup: { kind: 'warmup', seconds: 600, instruction: '10-minute easy jog or brisk walk', effort: 'very_easy' },
  workIntervals: {
    kind: 'repeat',
    count: 4,
    intervalSeconds: 240,
    recoverySeconds: 180,
    work: { kind: 'work', seconds: 240, instruction: '4-minute sustained effort at threshold', effort: 'hard' },
    recovery: { kind: 'recovery', seconds: 180, instruction: '3-minute active recovery jog', effort: 'very_easy' },
  },
  cooldown: { kind: 'cooldown', seconds: 600, instruction: '10-minute easy jog or walk', effort: 'very_easy' },
  totalSeconds: 600 + 4 * (240 + 180) + 600, // 600 + 1680 + 600 = 2880
};

/** Pace evidence gating result - typed, never "any" or unknown. */
export type PaceEvidenceResult =
  | { kind: 'numerical'; secondsPerKm: [number, number]; confidence: 'high' | 'medium' | 'low'; source: 'race' | 'time_trial' }
  | { kind: 'goal_time'; targetSecondsPerKm: [number, number]; note: 'goal-event pace only; does not calibrate training pace' }
  | { kind: 'effort_only'; message: string; effort: 'very_easy' | 'easy' | 'comfortable' | 'somewhat_hard' | 'hard' | 'all_out' }
  | { kind: 'unavailable'; reason: string };

/** Evidence-safe pace calculator.
 * - Numerical training pace only for recent reliable race/time-trial hard/all-out evidence.
 * - Target-time goal pace stays separate; must not calibrate training pace.
 * - All other cases return typed effort-only/unavailable results.
 */
export function computeTrainingPace(
  evidence: Readonly<{
    performance: Readonly<{
      distanceMeters: number;
      seconds: number;
      date: DateOnly | null;
      kind: 'race' | 'time_trial' | 'normal_run' | 'unknown';
      effort: 'easy' | 'moderate' | 'hard' | 'all_out' | 'unknown';
      quality: 'reliable' | 'approximate' | 'unknown';
      suitability: 'unassessed' | 'non_maximal' | 'incomplete';
    }>;
    context: Readonly<{
      lastRunningDate: DateOnly | null;
      interruption: string | null;
      interruptionReason: string | null;
      healthConcern: boolean;
    }>;
    trainingObjective: 'finish' | 'improve_performance';
  }>
): PaceEvidenceResult {
  const { performance, context, trainingObjective } = evidence;

  // --- Gating: only recent reliable race/time-trial hard/all-out evidence yields numerical pace ---
  const recentDateOk =
    performance.date !== null &&
    context.lastRunningDate !== null &&
    performance.date <= context.lastRunningDate;

  const reliabilityOk = performance.quality === 'reliable';
  const suitabilityOk = performance.suitability !== 'incomplete';
  const effortOk = [ 'hard', 'all_out' ].includes(performance.effort);

  const hasRecentReliableMaxEvidence = recentDateOk && reliabilityOk && suitabilityOk && effortOk;

  if (hasRecentReliableMaxEvidence) {
    const distanceMeters = performance.distanceMeters;
    const seconds = performance.seconds;
    const secondsPerKm = (seconds / (distanceMeters / 1000)) | 0; // integer sec/km for display

    return {
      kind: 'numerical',
      secondsPerKm: [Math.max(1, secondsPerKm - 5), secondsPerKm + 5],
      confidence: 'high',
      source: performance.kind,
    } as PaceEvidenceResult;
  }

  // --- Goal-time pace: separate from training pace; never calibrates training pace ---
  if (trainingObjective === 'improve_performance') {
    return {
      kind: 'goal_time',
      targetSecondsPerKm: [200, 400], // placeholder range; policy-specific
      note: 'goal-event pace only; does not calibrate training pace',
    } as PaceEvidenceResult;
  }

  // --- All other cases: typed effort-only or unavailable ---
  // Use type-safe checks since performance.effort is narrowed by the type
  const isEasyOrModerateNormalRun =
    performance.effort === 'easy' ||
    performance.effort === 'moderate' ||
    performance.kind === 'normal_run';

  if (isEasyOrModerateNormalRun) {
    return {
      kind: 'effort_only',
      message: 'Pace not available: evidence is easy/normal run; numerical training pace requires recent reliable race/time-trial hard/all-out effort.',
      effort: performance.effort,
    } as PaceEvidenceResult;
  }

  const isNonMaximalOrIncomplete =
    performance.suitability === 'non_maximal' ||
    performance.suitability === 'incomplete';

  if (isNonMaximalOrIncomplete) {
    return {
      kind: 'unavailable',
      reason: `Evidence not suitable for pace calibration: suitability=${performance.suitability}, kind=${performance.kind}, effort=${performance.effort}, quality=${performance.quality}, date=${performance.date?.toString() ?? 'missing'}`,
    } as PaceEvidenceResult;
  }

  // Fallback: effort-only with available fields
  return {
    kind: 'effort_only',
    message: 'Pace unavailable: insufficient reliable race/time-trial evidence.',
    effort: performance.effort,
  } as PaceEvidenceResult;
}