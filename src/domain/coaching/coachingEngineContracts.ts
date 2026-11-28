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

export type PaceCalibration = Readonly<{
  state: 'calibrated' | 'unavailable';
  reasonCodes: readonly string[];
  source: 'performance' | 'target_time' | 'none';
  performanceDate: string | null;
  ageDays: number | null;
  policyVersion: string;
  reviewStatus: 'draft';
  releaseBlocked: true;
}>;

export type PacePrescription = Readonly<{
  state: 'calibrated' | 'goal_pace_only' | 'unavailable';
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
const DRAFT_PACE_POLICY_VERSION = 'pace-calibration.v1.draft';

export const draftPacePolicy = Object.freeze({
  easyPaceMultiplier: 1.3,
  steadyPaceMultiplier: 1.12,
  thresholdPaceMultiplier: 1.05,
  intervalPaceMultiplier: 0.97,
  paceRangeSpread: 0.03,
  freshnessDays: 56,
  policyVersion: DRAFT_PACE_POLICY_VERSION,
  reviewStatus: 'draft' as const,
  releaseBlocked: true as const,
} as const);
