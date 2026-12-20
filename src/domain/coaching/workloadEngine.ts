import type { DateOnly } from '@/domain/calendar/dateOnly';
import { isDateOnly } from '@/domain/calendar/dateOnly';
import type {
  PlannedSession,
  SessionRequirement,
  WorkloadPlan,
  WorkloadQualityType,
} from './coachingEngineContracts';

export type WorkloadGoalFamily = '5k' | '10k' | 'half_marathon' | 'marathon';
export type WorkloadObjective = 'finish' | 'improve_performance';
export type WorkloadRunnerBand = 'true_beginner' | 'established';

export const MAX_ACTIVATABLE_PLAN_WEEKS = 104;

export function requiredDynamicTrainingDays(objective: WorkloadObjective): number {
  return objective === 'finish' ? 2 : 3;
}

export type WorkloadBlockerCode =
  | 'invalid_goal'
  | 'invalid_objective'
  | 'invalid_runner_band'
  | 'health_review_required'
  | 'reassessment_required'
  | 'quality_not_eligible'
  | 'insufficient_available_days'
  | 'insufficient_preferred_frequency'
  | 'invalid_start_date'
  | 'invalid_fixed_event_date'
  | 'insufficient_lead_time'
  | 'fixed_event_beyond_planning_horizon';

export type WorkloadBlocker = Readonly<{
  code: WorkloadBlockerCode;
  message: string;
}>;

export type WorkloadWeekMetadata = Readonly<{
  weekNumber: number;
  recoveryWeek: boolean;
  taperWeek: boolean;
  quality: WorkloadQualityType;
  highIntensityAvailable: boolean;
}>;

export type WorkloadPlanInput = Readonly<{
  goalFamily: WorkloadGoalFamily;
  objective: WorkloadObjective;
  availableDays: readonly number[];
  preferredFrequency: number | null;
  runnerBand: WorkloadRunnerBand;
  startDate: string;
  fixedEventDate: string | null;
  healthHeld: boolean;
  reassessmentHeld: boolean;
  qualityEligible: boolean;
  /** Projected duration; omitted legacy callers retain their authored window. */
  projectedWeeks?: number;
  /** New distance projection; legacy callers keep authored fixed windows. */
  dynamicDistance?: boolean;
}>;

const VERSION = 'workload-engine.v1.draft';
const POLICY_VERSION = 'workload-selection.v1.draft';

function isWorkloadGoalFamily(value: unknown): value is WorkloadGoalFamily {
  return value === '5k' || value === '10k' || value === 'half_marathon' || value === 'marathon';
}

function isWorkloadObjective(value: unknown): value is WorkloadObjective {
  return value === 'finish' || value === 'improve_performance';
}

function isWorkloadRunnerBand(value: unknown): value is WorkloadRunnerBand {
  return value === 'true_beginner' || value === 'established';
}

function calendarDaysBetween(start: DateOnly, end: DateOnly): number {
  const [y1, m1, d1] = start.split('-').map(Number);
  const [y2, m2, d2] = end.split('-').map(Number);
  const startMs = Date.UTC(y1, m1 - 1, d1);
  const endMs = Date.UTC(y2, m2 - 1, d2);
  return Math.round((endMs - startMs) / (24 * 60 * 60 * 1000));
}

export function inclusivePlanWeeks(startDate: DateOnly, eventDate: DateOnly): number {
  return Math.floor(calendarDaysBetween(startDate, eventDate) / 7) + 1;
}

function minimumDays(goalFamily: WorkloadGoalFamily, objective: WorkloadObjective): number {
  if (objective === 'improve_performance') return 3;
  if (goalFamily === 'marathon') return 3;
  return 2;
}

function requiredRoleNames(goalFamily: WorkloadGoalFamily, objective: WorkloadObjective): PlannedSession['role'][] {
  if (objective === 'improve_performance') return ['easy', 'quality', 'long'];
  if (goalFamily === 'marathon') return ['easy', 'quality', 'long'];
  return ['easy', 'long'];
}

function recommendedRoleName(goalFamily: WorkloadGoalFamily, runnerBand: WorkloadRunnerBand): PlannedSession['role'] {
  if (goalFamily === '5k' && runnerBand === 'true_beginner') return 'easy';
  return 'quality';
}

function defaultDuration(goalFamily: WorkloadGoalFamily): number {
  if (goalFamily === '5k') return 12;
  if (goalFamily === '10k') return 12;
  if (goalFamily === 'half_marathon') return 16;
  return 18;
}

function selectDuration(
  goalFamily: WorkloadGoalFamily,
  startDate: DateOnly,
  fixedEventDate: DateOnly | null,
  projectedWeeks?: number,
  dynamicDistance = false,
): { weeks: number | null; blocker: WorkloadBlocker | null } {
  if (dynamicDistance) {
    if (!Number.isInteger(projectedWeeks) || (projectedWeeks ?? 0) < 3) {
      return { weeks: null, blocker: { code: 'insufficient_lead_time', message: 'A valid projected duration is required.' } };
    }
    if (fixedEventDate === null) return { weeks: projectedWeeks!, blocker: null };
    const leadWeeks = inclusivePlanWeeks(startDate, fixedEventDate);
    if (leadWeeks > MAX_ACTIVATABLE_PLAN_WEEKS) {
      return { weeks: null, blocker: { code: 'fixed_event_beyond_planning_horizon', message: 'The fixed event date is beyond the supported planning horizon.' } };
    }
    if (leadWeeks < projectedWeeks!) {
      return { weeks: null, blocker: { code: 'insufficient_lead_time', message: 'Fixed event date is too soon for the projected preparation period.' } };
    }
    return { weeks: leadWeeks, blocker: null };
  }
  const tenKProjection = goalFamily === '10k' && Number.isInteger(projectedWeeks) && (projectedWeeks ?? 0) >= 3
    ? projectedWeeks!
    : null;
  if (fixedEventDate === null) {
    return { weeks: tenKProjection ?? defaultDuration(goalFamily), blocker: null };
  }
  const leadDays = calendarDaysBetween(startDate, fixedEventDate);
  // A fixed event belongs to an inclusive programme week. For example, an
  // event 11 weeks and four days after the Monday anchor is in week 12.
  const leadWeeks = Math.floor(leadDays / 7) + 1;

  if (goalFamily === '10k' && tenKProjection !== null) {
    if (leadWeeks < tenKProjection) {
      return { weeks: null, blocker: { code: 'insufficient_lead_time', message: 'Fixed 10K event date is too soon for the projected preparation period.' } };
    }
    return { weeks: leadWeeks, blocker: null };
  }
  if (goalFamily === '5k' || goalFamily === '10k') {
    if (leadWeeks < 12) {
      return { weeks: null, blocker: { code: 'insufficient_lead_time', message: 'Fixed event date is too soon for the required preparation period.' } };
    }
    return { weeks: 12, blocker: null };
  }

  if (goalFamily === 'half_marathon') {
    if (leadWeeks < 14) {
      return { weeks: null, blocker: { code: 'insufficient_lead_time', message: 'Half-marathon fixed event date requires at least 14 weeks of lead time.' } };
    }
    if (leadWeeks <= 15) return { weeks: 14, blocker: null };
    return { weeks: 16, blocker: null };
  }

  // marathon
  if (leadWeeks < 16) {
    return { weeks: null, blocker: { code: 'insufficient_lead_time', message: 'Marathon fixed event date requires at least 16 weeks of lead time.' } };
  }
  if (leadWeeks <= 17) return { weeks: 16, blocker: null };
  return { weeks: 18, blocker: null };
}

function buildRecoveryWeeks(weeks: number): number[] {
  const recovery: number[] = [];
  for (let w = 4; w <= weeks; w += 4) {
    if (w < weeks - 1) recovery.push(w);
  }
  return recovery;
}

function buildTaperWeeks(weeks: number, goalFamily: WorkloadGoalFamily | null): number[] {
  if (goalFamily === '10k') return [weeks - 1, weeks];
  if (weeks >= 14) return [weeks - 1, weeks];
  return [weeks];
}

function qualityForWeek(
  week: number,
  recoveryWeeks: Set<number>,
  taperWeeks: Set<number>,
  highIntensityAvailable: boolean,
  weekIndex: number,
): WorkloadQualityType {
  if (recoveryWeeks.has(week)) return 'controlled_steady';
  if (taperWeeks.has(week)) return 'controlled_steady';
  if (highIntensityAvailable) {
    return weekIndex % 2 === 0 ? 'norwegian_4x4' : 'controlled_quality';
  }
  return 'controlled_quality';
}

function isHighIntensityAvailable(
  runnerBand: WorkloadRunnerBand,
  healthHeld: boolean,
  reassessmentHeld: boolean,
  qualityEligible: boolean,
): boolean {
  if (runnerBand === 'true_beginner') return false;
  if (healthHeld) return false;
  if (reassessmentHeld) return false;
  if (!qualityEligible) return false;
  return true;
}

export function isHighIntensityQualityAvailable(input: WorkloadPlanInput): boolean {
  if (!isWorkloadRunnerBand(input.runnerBand)) return false;
  return isHighIntensityAvailable(
    input.runnerBand,
    input.healthHeld === true,
    input.reassessmentHeld === true,
    input.qualityEligible === true,
  );
}

export function selectWorkloadPlan(input: WorkloadPlanInput): WorkloadPlan & {
  kind: 'plan' | 'blocked';
  blockers: readonly WorkloadBlocker[];
  recoveryWeeks: readonly number[];
  taperWeeks: readonly number[];
  qualityRotation: readonly WorkloadQualityType[];
  weekMetadata: readonly WorkloadWeekMetadata[];
  highIntensityAvailable: boolean;
} {
  const blockers: WorkloadBlocker[] = [];

  let goalFamily: WorkloadGoalFamily | null = null;
  if (isWorkloadGoalFamily(input.goalFamily)) {
    goalFamily = input.goalFamily;
  } else {
    blockers.push({ code: 'invalid_goal', message: 'Goal family is not supported.' });
  }

  let objective: WorkloadObjective | null = null;
  if (isWorkloadObjective(input.objective)) {
    objective = input.objective;
  } else {
    blockers.push({ code: 'invalid_objective', message: 'Objective is not supported.' });
  }

  let runnerBand: WorkloadRunnerBand | null = null;
  if (isWorkloadRunnerBand(input.runnerBand)) {
    runnerBand = input.runnerBand;
  } else {
    blockers.push({ code: 'invalid_runner_band', message: 'Runner band is not supported.' });
  }

  const availableDaysCount = Array.isArray(input.availableDays)
    ? input.dynamicDistance
      ? new Set(input.availableDays.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)).size
      : input.availableDays.length
    : 0;

  const preferredFrequency =
    input.preferredFrequency === null
      ? null
      : typeof input.preferredFrequency === 'number' && Number.isFinite(input.preferredFrequency)
        ? Math.max(0, Math.trunc(input.preferredFrequency))
        : null;

  const healthHeld = input.healthHeld === true;
  const reassessmentHeld = input.reassessmentHeld === true;
  const qualityEligible = input.qualityEligible === true;
  const dynamicDayCount = input.dynamicDistance && preferredFrequency !== null && preferredFrequency > 0
    ? Math.min(availableDaysCount, preferredFrequency)
    : availableDaysCount;

  if (healthHeld) {
    blockers.push({ code: 'health_review_required', message: 'Health review is required before planning.' });
  }
  if (reassessmentHeld) {
    blockers.push({ code: 'reassessment_required', message: 'Reassessment is required before planning.' });
  }

  let startDate: DateOnly | null = null;
  if (isDateOnly(input.startDate)) {
    startDate = input.startDate;
  } else {
    blockers.push({ code: 'invalid_start_date', message: 'Start date must be a valid YYYY-MM-DD date.' });
  }

  let fixedEventDate: DateOnly | null = null;
  if (input.fixedEventDate === null) {
    fixedEventDate = null;
  } else if (typeof input.fixedEventDate === 'string') {
    if (isDateOnly(input.fixedEventDate)) {
      fixedEventDate = input.fixedEventDate;
    } else {
      blockers.push({ code: 'invalid_fixed_event_date', message: 'Fixed event date must be a valid YYYY-MM-DD date.' });
    }
  } else {
    blockers.push({ code: 'invalid_fixed_event_date', message: 'Fixed event date must be a valid YYYY-MM-DD date.' });
  }

  // Minimum days check (only if basic inputs valid).
  if (goalFamily && objective) {
    const minDays = input.dynamicDistance ? requiredDynamicTrainingDays(objective) : minimumDays(goalFamily, objective);
    if (availableDaysCount < minDays) {
      blockers.push({
        code: 'insufficient_available_days',
        message: `At least ${minDays} available days are required for ${goalFamily} ${objective}.`,
      });
    }
  }

  // Preferred frequency check for required sessions.
  if (goalFamily && objective) {
    const requiredCount = input.dynamicDistance
      ? requiredDynamicTrainingDays(objective)
      : requiredRoleNames(goalFamily, objective).length;
    if (preferredFrequency !== null && preferredFrequency > 0 && preferredFrequency < requiredCount) {
      blockers.push({
        code: 'insufficient_preferred_frequency',
        message: `Preferred frequency must support at least ${requiredCount} required sessions.`,
      });
    }
  }

  const highIntensityAvailable = runnerBand
    ? isHighIntensityAvailable(runnerBand, healthHeld, reassessmentHeld, qualityEligible)
    : false;

  // Draft performance plans use controlled quality when high-intensity work is
  // ineligible. A missing established-running history must not erase the role.
  const requiresQuality = input.dynamicDistance
    ? false
    : objective === 'improve_performance' || goalFamily === 'marathon';
  if (requiresQuality && goalFamily && objective && !qualityEligible) {
    blockers.push({ code: 'quality_not_eligible', message: 'Quality work is required but not eligible.' });
  }

  // Duration selection (may add blocker).
  let weeks: number | null = null;
  if (goalFamily && startDate && blockers.length === 0) {
    const durationResult = selectDuration(goalFamily, startDate, fixedEventDate, input.projectedWeeks, input.dynamicDistance);
    if (durationResult.blocker) blockers.push(durationResult.blocker);
    else weeks = durationResult.weeks;
  }

  const blocked = blockers.length > 0;

  const recoveryWeeks = weeks !== null ? buildRecoveryWeeks(weeks) : [];
  const taperWeeks = weeks !== null ? buildTaperWeeks(weeks, goalFamily) : [];
  const recoverySet = new Set(recoveryWeeks);
  const taperSet = new Set(taperWeeks);

  const recommendedIncluded =
    !blocked &&
    goalFamily !== null &&
    objective !== null &&
    objective === 'finish' &&
    runnerBand !== 'true_beginner' &&
    !input.dynamicDistance &&
    goalFamily !== 'marathon' &&
    dynamicDayCount >= 3 &&
    (preferredFrequency === null || preferredFrequency >= 3);

  const requiredRoles = goalFamily && objective
    ? input.dynamicDistance
      ? objective === 'improve_performance'
        ? ['easy' as const, 'quality' as const, 'long' as const]
        : ['easy' as const, 'long' as const]
      : requiredRoleNames(goalFamily, objective)
    : [];
  const recommendedRole = goalFamily && runnerBand ? recommendedRoleName(goalFamily, runnerBand) : 'quality';

  const includeRecommended =
    recommendedIncluded &&
    (recommendedRole !== 'quality' || qualityEligible);

  const hasQualitySession =
    !blocked &&
    (requiredRoles.includes('quality') || (includeRecommended && recommendedRole === 'quality'));

  const qualityRotation: WorkloadQualityType[] = [];
  const weekMetadata: WorkloadWeekMetadata[] = [];

  const sessions: PlannedSession[] = [];

  if (!blocked && weeks !== null && goalFamily && objective && runnerBand) {
    const rolesForWeekRequired = requiredRoles;

    for (let w = 1; w <= weeks; w++) {
      const qType = hasQualitySession
        ? input.dynamicDistance && !highIntensityAvailable
          ? 'controlled_steady'
          : qualityForWeek(w, recoverySet, taperSet, highIntensityAvailable, w - 1)
        : 'none';
      if (hasQualitySession) qualityRotation.push(qType);
      weekMetadata.push({
        weekNumber: w,
        recoveryWeek: recoverySet.has(w),
        taperWeek: taperSet.has(w),
        quality: qType,
        highIntensityAvailable,
      });

      const rolesForWeek: { role: PlannedSession['role']; requirement: SessionRequirement }[] = rolesForWeekRequired.map((role) => ({
        role,
        requirement: 'required',
      }));
      if (includeRecommended) {
        rolesForWeek.push({ role: recommendedRole, requirement: 'recommended' });
      }

      for (const entry of rolesForWeek) {
        const isQuality = entry.role === 'quality';
        const notes: string[] = [];
        if (recoverySet.has(w)) notes.push('recovery_week');
        if (taperSet.has(w)) notes.push('taper_week');
        if (isQuality) notes.push(qType);
        sessions.push({
          id: null,
          role: entry.role,
          requirement: entry.requirement,
          durationSeconds: null,
          distanceMeters: null,
          dayOfWeek: null,
          weekNumber: w,
          notes,
        });
      }
    }
  }

  const plan: WorkloadPlan & {
    kind: 'plan' | 'blocked';
    blockers: readonly WorkloadBlocker[];
    recoveryWeeks: readonly number[];
    taperWeeks: readonly number[];
    qualityRotation: readonly WorkloadQualityType[];
    weekMetadata: readonly WorkloadWeekMetadata[];
    highIntensityAvailable: boolean;
  } = {
    id: null,
    ownerId: null,
    version: VERSION,
    policyVersion: POLICY_VERSION,
    reviewStatus: 'draft',
    releaseBlocked: true,
    notForProduction: true,
    weeks: blocked ? null : weeks,
    sessionsPerWeek: blocked
      ? null
      : requiredRoles.length + (includeRecommended ? 1 : 0),
    sessions,
    reasonCodes: blocked ? blockers.map((b) => b.code) : [],
    kind: blocked ? 'blocked' : 'plan',
    blockers,
    recoveryWeeks,
    taperWeeks,
    qualityRotation,
    weekMetadata,
    highIntensityAvailable,
  };

  return plan;
}

export type { WorkloadPlan, WorkloadQualityType } from './coachingEngineContracts';
