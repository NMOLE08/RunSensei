// Draft event-distance workout builder. Produces immutable PolicyWorkout values
// for event-distance training. Never authorizes production use; invalid inputs throw.

import type { PaceRange, PacePrescription, SessionRequirement, WorkloadQualityType } from './coachingEngineContracts';
import { buildNorwegian4x4 } from './structuredQualityWorkouts';
import type { PolicyWorkout, PolicyWorkoutStep, TrainingTarget } from '@/domain/planning/multiDistancePolicy';

export type DraftEventDistanceWorkoutRole = 'easy' | 'quality' | 'long' | 'event';

export type DraftEventDistanceWorkoutInput = Readonly<{
  slot: string;
  role: DraftEventDistanceWorkoutRole;
  phase: string;
  purpose: string;
  requirement: SessionRequirement;
  durationMinutes: number | null;
  eventDistanceMeters: number | null;
  qualityType: WorkloadQualityType;
  pacePrescription: PacePrescription;
}>;

const ROLES: readonly DraftEventDistanceWorkoutRole[] = ['easy', 'quality', 'long', 'event'];
const QUALITY_TYPES: readonly WorkloadQualityType[] = ['norwegian_4x4', 'controlled_quality', 'controlled_steady', 'none'];
const REQUIREMENTS: readonly SessionRequirement[] = ['required', 'recommended'];
const PRESCRIPTION_STATES: readonly PacePrescription['state'][] = ['calibrated', 'estimated', 'goal_pace_only', 'unavailable'];

const EASY_EFFORT = 'easy';
const CONTROLLED_STEADY_EFFORT = 'controlled steady effort';
const CONTROLLED_QUALITY_EFFORT = 'controlled quality effort';
const EVENT_EFFORT = 'self-selected effort';

function fail(message: string): never {
  throw new Error(`buildDraftEventDistanceWorkout: ${message}`);
}

function requireNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') fail(`${field} must be a non-empty string`);
  return value;
}

function requirePositiveFinite(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) fail(`${field} must be a positive finite number`);
  return value;
}

function validatePaceRange(range: unknown, field: string): PaceRange {
  if (range === null || typeof range !== 'object') fail(`${field} must be a pace range object`);
  const candidate = range as PaceRange;
  if (typeof candidate.label !== 'string' || candidate.label.trim() === '') fail(`${field}.label must be a non-empty string`);
  if (typeof candidate.minSecondsPerKm !== 'number' || !Number.isFinite(candidate.minSecondsPerKm) || candidate.minSecondsPerKm <= 0) fail(`${field}.minSecondsPerKm must be a positive finite number`);
  if (typeof candidate.maxSecondsPerKm !== 'number' || !Number.isFinite(candidate.maxSecondsPerKm) || candidate.maxSecondsPerKm <= 0) fail(`${field}.maxSecondsPerKm must be a positive finite number`);
  if (candidate.minSecondsPerKm > candidate.maxSecondsPerKm) fail(`${field}.minSecondsPerKm must not exceed maxSecondsPerKm`);
  // Preserve the original object so pace ranges map exactly (no normalization, no dropped fields).
  return candidate;
}

function validatePacePrescription(prescription: unknown): PacePrescription {
  if (prescription === null || typeof prescription !== 'object') fail('pacePrescription is required');
  const candidate = prescription as PacePrescription;
  if (!PRESCRIPTION_STATES.includes(candidate.state)) fail(`pacePrescription.state must be one of ${PRESCRIPTION_STATES.join(', ')}`);
  if (!Array.isArray(candidate.paceRanges)) fail('pacePrescription.paceRanges must be an array');
  if (candidate.goalPaceRange !== null && candidate.goalPaceRange !== undefined) validatePaceRange(candidate.goalPaceRange, 'pacePrescription.goalPaceRange');
  return candidate;
}

function hasTrainingPace(prescription: PacePrescription): boolean {
  // Both reliable performance calibration and the lower-confidence onboarding
  // aggregate provide usable training ranges. Events still use goal pace only.
  return (prescription.state === 'calibrated' || prescription.state === 'estimated')
    && Array.isArray(prescription.paceRanges)
    && prescription.paceRanges.length > 0;
}

function findCalibratedRange(prescription: PacePrescription, label: string): PaceRange | null {
  if (!hasTrainingPace(prescription)) return null;
  const found = prescription.paceRanges.find((range) => range.label === label);
  if (found === undefined) return null;
  return validatePaceRange(found, `pacePrescription.paceRanges[label=${label}]`);
}

function durationTarget(seconds: number): TrainingTarget {
  return { kind: 'duration_seconds', value: seconds };
}

function durationStep(kind: PolicyWorkoutStep['kind'], instruction: string, purpose: string, effort: string | null, seconds: number, repeats: number, paceRange: PaceRange | null): PolicyWorkoutStep {
  return {
    kind,
    instruction,
    purpose,
    effort,
    target: durationTarget(seconds),
    repeats,
    ...(paceRange !== null ? { paceRange } : {}),
  };
}

function norwegianSteps(prescription: PacePrescription): { steps: readonly PolicyWorkoutStep[]; totalSeconds: number } {
  const workout = buildNorwegian4x4(prescription);
  const steps = workout.steps.map((step) => {
    const paceRange = step.paceRange !== null ? validatePaceRange(step.paceRange, `norwegian_4x4.${step.kind}.paceRange`) : null;
    return {
      kind: step.kind,
      instruction: step.label,
      purpose: step.kind,
      effort: step.effortCue,
      target: durationTarget(step.durationSeconds),
      repeats: step.repeats,
      ...(paceRange !== null ? { paceRange } : {}),
    };
  });
  return { steps, totalSeconds: workout.totalSeconds };
}

export function buildDraftEventDistanceWorkout(input: DraftEventDistanceWorkoutInput): PolicyWorkout {
  if (input === null || typeof input !== 'object') fail('input is required');

  const slot = requireNonEmptyString(input.slot, 'slot');
  const phase = requireNonEmptyString(input.phase, 'phase');
  const purpose = requireNonEmptyString(input.purpose, 'purpose');

  const role = input.role;
  if (!ROLES.includes(role)) fail(`role must be one of ${ROLES.join(', ')}`);

  const requirement = input.requirement;
  if (!REQUIREMENTS.includes(requirement)) fail(`requirement must be one of ${REQUIREMENTS.join(', ')}`);

  const qualityType = input.qualityType;
  if (!QUALITY_TYPES.includes(qualityType)) fail(`qualityType must be one of ${QUALITY_TYPES.join(', ')}`);

  // Role/quality consistency: quality sessions must carry a real quality type;
  // easy, long, and event sessions must not carry quality.
  if (role === 'quality') {
    if (qualityType === 'none') fail('quality role requires qualityType other than none');
  } else if (qualityType !== 'none') {
    fail(`${role} role requires qualityType none`);
  }

  // durationMinutes: null or a positive finite number. Required for timed roles (checked per role below).
  const durationMinutes = input.durationMinutes;
  if (durationMinutes !== null) requirePositiveFinite(durationMinutes, 'durationMinutes');

  // eventDistanceMeters: null or a positive finite number. Required for the event role (checked below).
  const eventDistanceMeters = input.eventDistanceMeters;
  if (eventDistanceMeters !== null) requirePositiveFinite(eventDistanceMeters, 'eventDistanceMeters');

  const pacePrescription = validatePacePrescription(input.pacePrescription);

  if (role === 'event') {
    if (eventDistanceMeters === null) fail('event role requires positive eventDistanceMeters');
    const target: TrainingTarget = { kind: 'distance_meters', value: eventDistanceMeters };
    // Event pace isolation: only goalPaceRange may attach; calibrated training ranges never leak onto events.
    const goalPaceRange = pacePrescription.goalPaceRange ?? null;
    const paceRange = goalPaceRange !== null ? validatePaceRange(goalPaceRange, 'pacePrescription.goalPaceRange') : null;
    const step: PolicyWorkoutStep = {
      kind: 'event',
      instruction: purpose,
      purpose: 'event',
      effort: EVENT_EFFORT,
      target,
      repeats: 1,
      ...(paceRange !== null ? { paceRange } : {}),
    };
    return {
      slot,
      role,
      phase,
      purpose,
      target,
      steps: [step],
      protected: true,
      requirement,
    };
  }

  let steps: readonly PolicyWorkoutStep[];
  let totalSeconds: number;

  if (role === 'quality' && qualityType === 'norwegian_4x4') {
    // Norwegian 4x4: exact buildNorwegian4x4 structure and pace ranges; fixed 2700s total.
    // durationMinutes must be null so no ignored duration can leak into the fixed 2700s total.
    if (durationMinutes !== null) fail('norwegian_4x4 requires durationMinutes null');
    const norwegian = norwegianSteps(pacePrescription);
    steps = norwegian.steps;
    totalSeconds = norwegian.totalSeconds;
  } else {
    if (durationMinutes === null) fail(`${role} role requires positive durationMinutes`);
    totalSeconds = durationMinutes * 60;

    let effort: string;
    let paceRange: PaceRange | null = null;

    if (role === 'easy' || role === 'long') {
      effort = EASY_EFFORT;
      // Easy/long: calibrated easy range only. Uncalibrated means effort-only.
      paceRange = findCalibratedRange(pacePrescription, 'easy');
    } else if (qualityType === 'controlled_steady') {
      effort = CONTROLLED_STEADY_EFFORT;
      // Controlled steady: steady range when calibrated; effort-only otherwise.
      paceRange = findCalibratedRange(pacePrescription, 'steady');
    } else if (qualityType === 'controlled_quality') {
      effort = CONTROLLED_QUALITY_EFFORT;
      // Controlled quality: threshold range when calibrated; effort-only otherwise.
      paceRange = findCalibratedRange(pacePrescription, 'threshold');
    } else {
      effort = CONTROLLED_QUALITY_EFFORT;
      paceRange = null;
    }

    steps = [durationStep('work', purpose, purpose, effort, totalSeconds, 1, paceRange)];
  }

  return {
    slot,
    role,
    phase,
    purpose,
    target: durationTarget(totalSeconds),
    steps,
    protected: role === 'long',
    requirement,
  };
}
