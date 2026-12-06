// Draft, review-candidate contracts for the corrected Stage 1 coaching engines.
// These are immutable value shapes only. They do not authorize production use.

export type SessionRequirement = 'required' | 'recommended';

export type PlannedSession = Readonly<{
  id: string | null;
  role: 'easy' | 'quality' | 'long' | 'recovery' | 'event';
  requirement: SessionRequirement;
  durationSeconds: number | null;
  distanceMeters: number | null;
  dayOfWeek: number | null;
  weekNumber: number | null;
  notes: readonly string[];
}>;

export type WorkloadQualityType =
  | 'norwegian_4x4'
  | 'controlled_quality'
  | 'controlled_steady'
  | 'none';

export type WorkloadPlan = Readonly<{
  id: string | null;
  ownerId: string | null;
  version: string;
  policyVersion: string;
  reviewStatus: 'draft';
  releaseBlocked: true;
  notForProduction: true;
  weeks: number | null;
  sessionsPerWeek: number | null;
  sessions: readonly PlannedSession[];
  reasonCodes: readonly string[];
  // Stage 2 metadata. Strictly required by the workload engine.
  kind: 'plan' | 'blocked';
  blockers: readonly Readonly<{ code: string; message: string }>[];
  recoveryWeeks: readonly number[];
  taperWeeks: readonly number[];
  qualityRotation: readonly WorkloadQualityType[];
  weekMetadata: readonly Readonly<{
    weekNumber: number;
    recoveryWeek: boolean;
    taperWeek: boolean;
    quality: WorkloadQualityType;
    highIntensityAvailable: boolean;
  }>[];
  highIntensityAvailable: boolean;
}>;

export type PaceRange = Readonly<{
  label: string;
  description: string | null;
  // Faster bound (lower seconds/km).
  minSecondsPerKm: number;
  // Slower bound (higher seconds/km).
  maxSecondsPerKm: number;
}>;

export type PaceCalibrationSource = 'performance' | 'onboarding_aggregate' | 'onboarding_longest_session' | 'completed_easy_runs' | 'target_time' | 'none';
export type PaceCalibrationConfidence = 'reliable' | 'estimated' | 'unavailable';

export type PaceCalibration = Readonly<{
  state: 'calibrated' | 'estimated' | 'unavailable';
  reasonCodes: readonly string[];
  source: PaceCalibrationSource;
  /** Optional for backwards compatibility with stored calibration snapshots. */
  confidence?: PaceCalibrationConfidence;
  performanceDate: string | null;
  ageDays: number | null;
  policyVersion: string;
  reviewStatus: 'draft';
  releaseBlocked: true;
}>;

export type PacePrescription = Readonly<{
  state: 'calibrated' | 'estimated' | 'goal_pace_only' | 'unavailable';
  policyVersion: string;
  reviewStatus: 'draft';
  releaseBlocked: true;
  draftOnly: true;
  notForProduction: true;
  benchmarkSecondsPerKm: number | null;
  paceRanges: readonly PaceRange[];
  calibration: PaceCalibration;
  goalPaceSecondsPerKm: number | null;
  reasonCodes: readonly string[];
  // Optional labelled goal pace range when target time/distance are positive.
  goalPaceRange: PaceRange | null;
}>;

/**
 * Additive, presentation-only guidance derived from onboarding evidence.
 * It is explicitly not policy-authorized and never changes authored policy
 * tables, release gates, or workout targets.
 */
export type PersonalizedPaceGuidance = Readonly<{
  kind: 'personalized_pace_guidance';
  policyAuthorized: false;
  source: 'performance' | 'onboarding_aggregate' | 'onboarding_longest_session';
  confidence: 'reliable' | 'estimated';
  benchmarkSecondsPerKm: number | null;
  ranges: readonly PaceRange[];
  reasonCodes: readonly string[];
}>;

export type StructuredWorkoutStep = Readonly<{
  kind: 'warmup' | 'work' | 'recovery' | 'cooldown';
  label: string;
  durationSeconds: number;
  repeats: number;
  paceSecondsPerKm: number | null;
  paceRange: PaceRange | null;
  effortCue: string | null;
  rpe: string | null;
  talkTest: string | null;
}>;

export type StructuredQualityWorkout = Readonly<{
  kind: 'norwegian_4x4';
  policyVersion: string;
  reviewStatus: 'draft';
  releaseBlocked: true;
  notForProduction: true;
  totalSeconds: number;
  warmupSeconds: number;
  workSeconds: number;
  recoverySeconds: number;
  cooldownSeconds: number;
  workIntervals: number;
  recoveryIntervals: number;
  steps: readonly StructuredWorkoutStep[];
  reasonCodes: readonly string[];
}>;

// Named immutable draft pace policy. Formulas are auditable against these values.
const DRAFT_PACE_POLICY_VERSION = 'pace-calibration.v2.draft';

export const draftPacePolicy = Object.freeze({
  easyPaceMultiplier: 1.3,
  steadyPaceMultiplier: 1.12,
  thresholdPaceMultiplier: 1.05,
  intervalPaceMultiplier: 0.97,
  paceRangeSpread: 0.03,
  freshnessDays: 56,
  // Deliberately broad engineering bounds. Values outside this range are more
  // likely to be unit/input mistakes than useful running calibration evidence.
  aggregateMinimumSecondsPerKm: 120,
  aggregateMaximumSecondsPerKm: 1800,
  policyVersion: DRAFT_PACE_POLICY_VERSION,
  reviewStatus: 'draft' as const,
  releaseBlocked: true as const,
} as const);
