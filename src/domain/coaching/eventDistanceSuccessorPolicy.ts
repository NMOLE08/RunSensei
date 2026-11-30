// Calendar-only event-distance successor policy.
//
// Builds an immutable MultiDistanceTrainingPolicy for event-distance goal
// families (5K, 10K, half marathon, marathon) from a WorkloadPlan plus a
// PacePrescription. The workload engine supplies structure only; authored
// session content is emitted verbatim and never rewritten. Personal time
// feasibility is outside this successor policy's scope:
// `availabilityTimeRequirement: 'not_collected'`, no confirmed-day-limit
// evidence, nothing inferred about a runner's time. Pace attaches only from
// reliable performance calibration or the lower-confidence onboarding
// estimate; events carry only optional goal pace. This successor is never
// release-authorized; invalid inputs throw.

import type { GoalFamily, MultiDistanceTrainingPolicy, PolicyWeek, PolicyWorkout } from '@/domain/planning/multiDistancePolicy';
import type { PacePrescription, PlannedSession, SessionRequirement, WorkloadPlan, WorkloadQualityType } from './coachingEngineContracts';
import { buildDraftEventDistanceWorkout } from './eventDistanceWorkoutBuilder';

export type EventDistanceSuccessorGoalFamily = GoalFamily;

export type BuildEventDistanceSuccessorPolicyInput = Readonly<{
  goalFamily: EventDistanceSuccessorGoalFamily;
  workloadPlan: WorkloadPlan;
  pacePrescription: PacePrescription;
}>;

export const EVENT_DISTANCE_SUCCESSOR_POLICY_ID_PREFIX = 'runsensei.event_distance_successor' as const;
export const EVENT_DISTANCE_SUCCESSOR_POLICY_VERSION = '2.0.0-draft' as const;
export const EVENT_DISTANCE_SUCCESSOR_LIFECYCLE = 'under_review' as const;
export const EVENT_DISTANCE_SUCCESSOR_AVAILABILITY_TIME_REQUIREMENT = 'not_collected' as const;
export const EVENT_DISTANCE_SUCCESSOR_TIME_WARNING = 'personal_time_availability_not_assessed' as const;
export const EVENT_DISTANCE_SUCCESSOR_REMOVED_EVIDENCE = 'confirmed_day_limits' as const;

const GOAL_FAMILIES: readonly EventDistanceSuccessorGoalFamily[] = ['5k', '10k', 'half_marathon', 'marathon'];
const EVENT_DISTANCE_METERS: Readonly<Record<EventDistanceSuccessorGoalFamily, number>> = {
  '5k': 5_000,
  '10k': 10_000,
  half_marathon: 21_097.5,
  marathon: 42_195,
};

// Conservative authored durations for timed sessions. The workload engine
// supplies structure, not minutes; every timed target stays internally
// consistent with its steps. Norwegian 4x4 is a fixed 2700s structure.
const EASY_MINUTES = 30;
const QUALITY_MINUTES = 45;
const LONG_MINUTES = 60;

function fail(message: string): never {
  throw new Error(`buildEventDistanceSuccessorPolicy: ${message}`);
}

export function buildEventDistanceSuccessorPolicy(input: BuildEventDistanceSuccessorPolicyInput): MultiDistanceTrainingPolicy {
  if (input === null || typeof input !== 'object') fail('input is required');
  const goalFamily = input.goalFamily;
  if (!GOAL_FAMILIES.includes(goalFamily)) fail(`goalFamily must be one of ${GOAL_FAMILIES.join(', ')}`);
  const workloadPlan = input.workloadPlan;
  if (workloadPlan === null || typeof workloadPlan !== 'object') fail('workloadPlan is required');
  if (workloadPlan.kind === 'blocked') fail('workloadPlan is blocked');
  if (typeof workloadPlan.weeks !== 'number' || !Number.isInteger(workloadPlan.weeks) || workloadPlan.weeks < 1) fail('workloadPlan.weeks must be a positive integer');
  if (!Array.isArray(workloadPlan.sessions)) fail('workloadPlan.sessions must be an array');
  const pacePrescription = input.pacePrescription;
  if (pacePrescription === null || typeof pacePrescription !== 'object') fail('pacePrescription is required');

  const totalWeeks = workloadPlan.weeks;
  const recoverySet = new Set(workloadPlan.recoveryWeeks ?? []);
  const taperSet = new Set(workloadPlan.taperWeeks ?? []);
  const metadataByWeek = new Map((workloadPlan.weekMetadata ?? []).map((item) => [item.weekNumber, item]));

  const sessionsByWeek = new Map<number, PlannedSession[]>();
  for (const session of workloadPlan.sessions) {
    const weekNumber = session.weekNumber;
    if (weekNumber === null || !Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > totalWeeks) continue;
    const list = sessionsByWeek.get(weekNumber) ?? [];
    list.push(session);
    sessionsByWeek.set(weekNumber, list);
  }

  const eventDistanceMeters = EVENT_DISTANCE_METERS[goalFamily];
  const weeks: PolicyWeek[] = [];
  for (let weekNumber = 1; weekNumber <= totalWeeks; weekNumber += 1) {
    const metadata = metadataByWeek.get(weekNumber);
    const recoveryWeek = recoverySet.has(weekNumber) || metadata?.recoveryWeek === true;
    const taperWeek = taperSet.has(weekNumber) || metadata?.taperWeek === true;
    const isFinalWeek = weekNumber === totalWeeks;
    const phase = isFinalWeek ? 'event' : taperWeek ? 'taper' : recoveryWeek ? 'recovery' : 'training';
    const qualityType = qualityForWeek(metadata?.quality);
    const weekSessions = sessionsByWeek.get(weekNumber) ?? [];

    const workouts: PolicyWorkout[] = [];
    for (const session of weekSessions) {
      const role = roleFor(session.role);
      if (role === null) continue; // workload event sessions are replaced by the explicit final event below
      if (isFinalWeek && role === 'long') continue; // the goal event replaces the long run in the final week
      workouts.push(workoutFor(role, sessionRequirement(session.requirement), phase, pacePrescription, qualityType));
    }

    if (isFinalWeek) {
      // Exactly one event keeps the final-week frequency stable; place it last
      // so calendar placement can honour a fixed goal date.
      workouts.push(
        buildDraftEventDistanceWorkout({
          slot: 'event',
          role: 'event',
          phase: 'event',
          purpose: `${goalFamily} goal event`,
          requirement: 'required',
          durationMinutes: null,
          eventDistanceMeters,
          qualityType: 'none',
          pacePrescription,
        }),
      );
    }

    weeks.push({ week: weekNumber, phase, recoveryWeek, taper: taperWeek, workouts });
  }

  if (weeks.some((week) => week.workouts.length === 0)) fail('every week must contain at least one workout');

  const supportedFrequency = [...new Set(weeks.map((week) => week.workouts.length))].sort((a, b) => a - b);

  return {
    id: `${EVENT_DISTANCE_SUCCESSOR_POLICY_ID_PREFIX}.${goalFamily}`,
    version: EVENT_DISTANCE_SUCCESSOR_POLICY_VERSION,
    goalFamily,
    lifecycle: EVENT_DISTANCE_SUCCESSOR_LIFECYCLE,
    releaseAuthorized: false,
    supportedFrequency,
    minimumRecoveryDays: 0,
    availabilityTimeRequirement: EVENT_DISTANCE_SUCCESSOR_AVAILABILITY_TIME_REQUIREMENT,
    sourceReferences: [`${workloadPlan.version}`, `${workloadPlan.policyVersion}`, `${pacePrescription.policyVersion}`],
    requiredEvidence: ['current_weekly_minutes', 'current_longest_session_minutes', 'comfortable_run_minutes', 'current_capacity_confirmation', 'available_days'],
    missingCapabilities: ['coach_review_required', 'no_automatic_adaptation', EVENT_DISTANCE_SUCCESSOR_TIME_WARNING],
    weeks,
  };
}

function qualityForWeek(quality: WorkloadQualityType | undefined): WorkloadQualityType {
  return quality ?? 'none';
}

function sessionRequirement(value: SessionRequirement | undefined): SessionRequirement {
  return value === 'recommended' ? 'recommended' : 'required';
}

function roleFor(role: PlannedSession['role']): 'easy' | 'quality' | 'long' | null {
  if (role === 'quality') return 'quality';
  if (role === 'long') return 'long';
  if (role === 'event') return null; // handled by the explicit final event
  return 'easy'; // 'easy' and any recovery work map to easy running
}

function workoutFor(role: 'easy' | 'quality' | 'long', requirement: SessionRequirement, phase: string, pacePrescription: PacePrescription, qualityType: WorkloadQualityType): PolicyWorkout {
  if (role === 'quality') {
    const effectiveQuality: Exclude<WorkloadQualityType, 'none'> = qualityType === 'none' ? 'controlled_quality' : qualityType;
    const norwegian = effectiveQuality === 'norwegian_4x4';
    return buildDraftEventDistanceWorkout({
      slot: 'quality',
      role: 'quality',
      phase,
      purpose: `Quality session (${effectiveQuality})`,
      requirement,
      durationMinutes: norwegian ? null : QUALITY_MINUTES,
      eventDistanceMeters: null,
      qualityType: effectiveQuality,
      pacePrescription,
    });
  }
  const minutes = role === 'long' ? LONG_MINUTES : EASY_MINUTES;
  return buildDraftEventDistanceWorkout({
    slot: role,
    role,
    phase,
    purpose: role === 'long' ? 'Long conversational run' : 'Easy running',
    requirement,
    durationMinutes: minutes,
    eventDistanceMeters: null,
    qualityType: 'none',
    pacePrescription,
  });
}