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
import { eventWorkoutMinutes, type RunnerWorkloadBaseline } from './eventDistanceWorkoutProgression';
import type { TenKLongRunProjection } from './tenKLongRunProjection';
import type { DistanceLongRunProjection } from './distanceLongRunProjection';

export type EventDistanceSuccessorGoalFamily = GoalFamily;

export type BuildEventDistanceSuccessorPolicyInput = Readonly<{
  goalFamily: EventDistanceSuccessorGoalFamily;
  workloadPlan: WorkloadPlan;
  pacePrescription: PacePrescription;
  baseline?: RunnerWorkloadBaseline;
  tenKProjection?: TenKLongRunProjection | null;
  distanceProjection?: DistanceLongRunProjection | null;
  /**
   * Explicit opt-in to the draft 8%-compounding easy build. Distance
   * projections default to the approved v4.1 linear easy progression and only
   * opted-in output receives the v4.2 draft version.
   */
  easyBuildProgression?: 'linear' | 'eight_percent';
  /** Explicit current easy duration for a future-only revision. */
  easyStartMinutes?: number;
}>;

export const EVENT_DISTANCE_SUCCESSOR_POLICY_ID_PREFIX = 'runsensei.event_distance_successor' as const;
export const EVENT_DISTANCE_SUCCESSOR_POLICY_VERSION = '3.0.0-draft' as const;
const DISTANCE_POLICY_VERSION = '4.1.0-draft' as const;
const EASY_BUILD_DISTANCE_POLICY_VERSION = '4.2.0-draft' as const;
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
const PROGRESSION_SOURCE: Readonly<Record<EventDistanceSuccessorGoalFamily, string>> = {
  '5k': 'nyrr-5k-conservative-reference',
  '10k': 'nyrr-10k-conservative-reference',
  half_marathon: 'nyrr-half-marathon-conservative-reference',
  marathon: 'nyrr-marathon-conservative-reference',
};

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
  if (input.tenKProjection && (goalFamily !== '10k' || input.tenKProjection.targetReachedWeek === null || input.tenKProjection.estimatedWeeks !== workloadPlan.weeks)) {
    fail('10K projection must match the 10K workload');
  }
  if (input.distanceProjection && (input.distanceProjection.goalDistanceMeters !== EVENT_DISTANCE_METERS[goalFamily] || input.distanceProjection.estimatedWeeks !== workloadPlan.weeks)) {
    fail('distance projection must match the workload');
  }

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

  const easyBuildProgression = input.easyBuildProgression === 'eight_percent' ? 'eight_percent' : 'linear';
  const eventDistanceMeters = EVENT_DISTANCE_METERS[goalFamily];
  const weeks: PolicyWeek[] = [];
  for (let weekNumber = 1; weekNumber <= totalWeeks; weekNumber += 1) {
    const metadata = metadataByWeek.get(weekNumber);
    const recoveryWeek = recoverySet.has(weekNumber) || metadata?.recoveryWeek === true;
    const taperWeek = taperSet.has(weekNumber) || metadata?.taperWeek === true;
    const isFinalWeek = weekNumber === totalWeeks;
    const phase = isFinalWeek ? 'event' : taperWeek ? 'taper' : recoveryWeek ? 'recovery' : 'training';
    const qualityType = qualityForDistance(goalFamily, qualityForWeek(metadata?.quality));
    const weekSessions = sessionsByWeek.get(weekNumber) ?? [];

    const workouts: PolicyWorkout[] = [];
    for (const session of weekSessions) {
      const role = roleFor(session.role);
      if (role === null) continue; // workload event sessions are replaced by the explicit final event below
      if (isFinalWeek && role === 'long') continue; // the goal event replaces the long run in the final week
      workouts.push(workoutFor(goalFamily, role, sessionRequirement(session.requirement), phase, pacePrescription, qualityType, weekNumber, totalWeeks, input.baseline ?? null, input.tenKProjection ?? null, input.distanceProjection ?? null, easyBuildProgression, input.easyStartMinutes));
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
    version: input.distanceProjection
      ? easyBuildProgression === 'eight_percent'
        ? EASY_BUILD_DISTANCE_POLICY_VERSION
        : DISTANCE_POLICY_VERSION
      : goalFamily === '10k' && input.tenKProjection ? '3.1.0-draft' : EVENT_DISTANCE_SUCCESSOR_POLICY_VERSION,
    goalFamily,
    lifecycle: EVENT_DISTANCE_SUCCESSOR_LIFECYCLE,
    releaseAuthorized: false,
    supportedFrequency,
    minimumRecoveryDays: 0,
    availabilityTimeRequirement: EVENT_DISTANCE_SUCCESSOR_AVAILABILITY_TIME_REQUIREMENT,
    sourceReferences: [`${workloadPlan.version}`, `${workloadPlan.policyVersion}`, `${pacePrescription.policyVersion}`, PROGRESSION_SOURCE[goalFamily], input.distanceProjection?.policyVersion ?? input.tenKProjection?.policyVersion ?? 'distance-specific-workout-progression.v1.draft'],
    requiredEvidence: input.distanceProjection ? ['goal_distance', 'available_days', 'health_review'] : ['current_weekly_minutes', 'current_longest_session_minutes', 'comfortable_run_minutes', 'current_capacity_confirmation', 'available_days'],
    missingCapabilities: easyBuildProgression === 'eight_percent'
      ? ['coach_review_required', EVENT_DISTANCE_SUCCESSOR_TIME_WARNING]
      : ['coach_review_required', 'no_automatic_adaptation', EVENT_DISTANCE_SUCCESSOR_TIME_WARNING],
    weeks,
  };
}

function qualityForWeek(quality: WorkloadQualityType | undefined): WorkloadQualityType {
  return quality ?? 'none';
}

function qualityForDistance(goal: EventDistanceSuccessorGoalFamily, quality: WorkloadQualityType): WorkloadQualityType {
  // Long-distance build weeks use controlled work. The 4x4 interval rotation
  // remains available to the shorter event families only.
  if ((goal === 'half_marathon' || goal === 'marathon') && quality === 'norwegian_4x4') return 'controlled_quality';
  return quality;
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

function workoutFor(goal: EventDistanceSuccessorGoalFamily, role: 'easy' | 'quality' | 'long', requirement: SessionRequirement, phase: string, pacePrescription: PacePrescription, qualityType: WorkloadQualityType, week: number, totalWeeks: number, baseline: RunnerWorkloadBaseline | null, tenKProjection: TenKLongRunProjection | null, distanceProjection: DistanceLongRunProjection | null, easyBuildProgression: 'linear' | 'eight_percent', easyStartMinutes?: number): PolicyWorkout {
  const tenKMinutes = distanceProjection
    ? projectedDistanceMinutes(role, week, distanceProjection, baseline, easyBuildProgression, easyStartMinutes)
    : goal === '10k' && tenKProjection
    ? projectedTenKMinutes(role, week, tenKProjection, baseline)
    : null;
  if (role === 'quality') {
    const effectiveQuality: Exclude<WorkloadQualityType, 'none'> = qualityType === 'none' ? 'controlled_quality' : qualityType;
    const norwegian = effectiveQuality === 'norwegian_4x4';
    return buildDraftEventDistanceWorkout({
      slot: 'quality',
      role: 'quality',
      phase,
      purpose: `Quality session (${effectiveQuality})`,
      requirement,
      durationMinutes: norwegian ? null : tenKMinutes ?? eventWorkoutMinutes(goal, 'quality', week, totalWeeks, baseline),
      eventDistanceMeters: null,
      qualityType: effectiveQuality,
      pacePrescription,
    });
  }
  const minutes = tenKMinutes ?? eventWorkoutMinutes(goal, role, week, totalWeeks, baseline);
  return buildDraftEventDistanceWorkout({
    slot: role,
    role,
    phase,
    purpose: distanceProjection?.baselineSource === 'prescribed_run_walk' ? role === 'long' ? 'Long easy run/walk' : 'Easy run/walk' : role === 'long' ? 'Long conversational run' : 'Easy running',
    requirement,
    durationMinutes: minutes,
    eventDistanceMeters: null,
    qualityType: 'none',
    pacePrescription,
  });
}

function projectedDistanceMinutes(role: 'easy' | 'quality' | 'long', week: number, projection: DistanceLongRunProjection, baseline: RunnerWorkloadBaseline | null, easyBuildProgression: 'linear' | 'eight_percent', easyStartMinutes?: number): number {
  const projected = projection.weeks[week - 1];
  if (!projected) fail('distance projection does not match workload weeks');
  if (role === 'long') return projected.longRunMinutes!;
  const progress = Math.min(1, (week - 1) / Math.max(1, projection.targetReachedWeek - 1));
  if (role === 'quality') {
    const build = 30 + 20 * progress;
    const factor = projected.phase === 'recovery' ? 0.8 : projected.phase === 'taper' ? 0.75 : projected.phase === 'event' ? 0.6 : 1;
    return Math.max(10, Math.round(build * factor));
  }
  const easyStart = easyBuildProgression === 'eight_percent'
    ? easyStartMinutes !== undefined && Number.isFinite(easyStartMinutes) && easyStartMinutes > 0
      ? Math.round(easyStartMinutes)
      : baseline?.weeklyMinutes ? Math.max(15, Math.min(35, Math.round(baseline.weeklyMinutes / 3))) : 15
    : Math.max(15, Math.min(35, Math.round((baseline?.weeklyMinutes ?? 60) / 3)));
  return easyBuildProgression === 'eight_percent'
    ? compoundingEasyMinutes(week, projection, easyStart)
    : approvedLinearEasyMinutes(week, projection, easyStart);
}

const EASY_BUILD_FACTOR = 1.08;
const EASY_RECOVERY_FACTOR = 0.8;
const EASY_TAPER_FACTOR = 0.75;
const EASY_EVENT_FACTOR = 0.6;

/** Approved v4.1 easy progression: a gentle linear ramp to the target week. */
function approvedLinearEasyMinutes(week: number, projection: DistanceLongRunProjection, easyStart: number): number {
  const progress = Math.min(1, (week - 1) / Math.max(1, projection.targetReachedWeek - 1));
  const build = easyStart + 10 * progress;
  const factor = projection.weeks[week - 1]!.phase === 'recovery'
    ? EASY_RECOVERY_FACTOR
    : projection.weeks[week - 1]!.phase === 'taper'
    ? EASY_TAPER_FACTOR
    : projection.weeks[week - 1]!.phase === 'event'
    ? EASY_EVENT_FACTOR
    : 1;
  return Math.round(build * factor);
}

function compoundingEasyMinutes(week: number, projection: DistanceLongRunProjection, easyStart: number): number {
  // Opt-in draft: each build week compounds 8% from the previous build peak,
  // recovery weeks take 80%, and the taper takes 75%. The event week keeps its
  // existing reduction.
  let builds = 0;
  let peak = easyStart;
  for (let index = 0; index < week; index += 1) {
    if (projection.weeks[index]?.phase !== 'build') continue;
    if (builds > 0) peak *= EASY_BUILD_FACTOR;
    builds += 1;
  }
  const factor = projection.weeks[week - 1]!.phase === 'recovery'
    ? EASY_RECOVERY_FACTOR
    : projection.weeks[week - 1]!.phase === 'taper'
    ? EASY_TAPER_FACTOR
    : projection.weeks[week - 1]!.phase === 'event'
    ? EASY_EVENT_FACTOR
    : 1;
  return Math.max(10, Math.round(peak * factor));
}

function projectedTenKMinutes(role: 'easy' | 'quality' | 'long', week: number, projection: TenKLongRunProjection, baseline: RunnerWorkloadBaseline | null): number {
  const projected = projection.weeks[week - 1];
  if (!projected) fail('10K projection does not match workload weeks');
  if (role === 'long') return projected.longRunMinutes!;
  const progress = Math.min(1, (week - 1) / Math.max(1, projection.targetReachedWeek! - 1));
  const easyStart = Math.max(20, Math.min(35, Math.round((baseline?.weeklyMinutes ?? 75) / 3)));
  const build = role === 'easy'
    ? easyStart + 10 * progress
    : 45 + 15 * progress;
  const factor = projected.phase === 'recovery' ? 0.8 : projected.phase === 'taper' ? 0.7 : projected.phase === 'event' ? 0.6 : 1;
  return Math.round(build * factor);
}
