import type { FitnessAssessmentDraft, FitnessAssessmentResult } from '@/domain/assessment/types';
import { buildMultiDistancePlanningInput } from './multiDistancePlanningInput';
import { schedulePolicyWeek, validateMultiDistancePolicy, type GoalFamily, type MultiDistanceTrainingPolicy, type PolicyWorkout, type ScheduledPolicyWorkout } from '@/domain/planning/multiDistancePolicy';
import { normalizeCoachingEvidence } from '@/domain/coaching/normalizeEvidence';
import { paceEvidenceDraftForDynamicPlan } from '@/domain/coaching/currentPaceEvidence';
import { calculatePacePrescription, prescriptionFromCompletedEasyRuns } from '@/domain/coaching/paceCalculator';
import { projectDistanceLongRuns } from '@/domain/coaching/distanceLongRunProjection';
import { selectWorkloadPlan, type WorkloadObjective } from '@/domain/coaching/workloadEngine';
import { buildEventDistanceSuccessorPolicy } from '@/domain/coaching/eventDistanceSuccessorPolicy';
import { runnerLocalDate } from '@/domain/planning/beginner5kRunnerEvidence';
import { isDateOnly, type DateOnly } from '@/domain/calendar/dateOnly';

export type EventDistanceCandidate =
  | Readonly<{ kind: 'plan'; goalFamily: '5k' | '10k' | 'half_marathon' | 'marathon'; title: string; policy: MultiDistanceTrainingPolicy; weeks: readonly { week: number; workouts: readonly ScheduledPolicyWorkout[]; recoveryWeek: boolean; taper: boolean }[]; validation: { valid: true; issues: readonly [] } }>
  | Readonly<{ kind: 'blocked'; goalFamily: '5k' | '10k' | 'half_marathon' | 'marathon'; reasonCodes: readonly string[] }>;

export type EventDistanceCandidateOptions = { completedEasyPaceSecondsPerKm?: number; observedLongestRunMinutes?: number; easyStartMinutes?: number; easyBuildProgression?: 'eight_percent'; minimumWeeks?: number };

export function generateEventDistanceCandidate(draft: FitnessAssessmentDraft, assessment: FitnessAssessmentResult, options: EventDistanceCandidateOptions = {}): EventDistanceCandidate | null {
  if (draft.goal !== '5k' && draft.goal !== '10k' && draft.goal !== 'half_marathon' && draft.goal !== 'marathon') return null;
  const goalFamily = draft.goal;
  const blocked = (...reasonCodes: string[]): EventDistanceCandidate => ({ kind: 'blocked', goalFamily, reasonCodes });
  const readinessBlocker = eventReadinessBlocker(draft);
  if (readinessBlocker) return blocked(readinessBlocker);
  const objective = workloadObjective(draft.trainingObjective);
  if (objective === null) return blocked('training_objective_required');
  const planning = buildMultiDistancePlanningInput(draft, assessment);
  if (planning.kind === 'blocked') return blocked(...planning.reasonCodes);
  const evaluationDate = evaluationDateFor(assessment.createdAt, draft.timezone);
  if (evaluationDate === null) return blocked('assessment_date_invalid');
  const evidence = normalizeCoachingEvidence(paceEvidenceDraftForDynamicPlan(draft), evaluationDate);
  const targetTimeSeconds = positive(draft.targetTimeSeconds);
  const goalDistanceMeters = goalFamily === '5k' ? 5_000 : goalFamily === '10k' ? 10_000 : goalFamily === 'half_marathon' ? 21_097.5 : 42_195;
  const onboardingPace = calculatePacePrescription({ evidence, targetTimeSeconds, targetDistanceMeters: goalDistanceMeters, evaluationDate });
  const pace = options.completedEasyPaceSecondsPerKm === undefined ? onboardingPace : prescriptionFromCompletedEasyRuns(options.completedEasyPaceSecondsPerKm, onboardingPace);
  const easyRange = pace.paceRanges.find((range) => range.label === 'easy');
  const easyPaceSecondsPerKm = easyRange ? (easyRange.minSecondsPerKm + easyRange.maxSecondsPerKm) / 2 : null;
  const observedLongestRunMinutes = options.observedLongestRunMinutes ?? (draft.currentTrainingStatus === 'first_time_runner' || (draft.currentTrainingStatus === 'returning_after_break' && !draft.currentCapabilityConfirmedAt)
    ? null : planning.evidence.longestSessionMinutes);
  // The v4.2 draft opens a new plan between repeatable comfort and the single
  // longest session. An active-plan revision uses its measured long run instead.
  const comfortableRunMinutes = options.easyBuildProgression === 'eight_percent'
    && options.observedLongestRunMinutes === undefined && observedLongestRunMinutes !== null
    ? planning.evidence.comfortableRunMinutes : null;
  const projection = projectDistanceLongRuns({ goalDistanceMeters, observedLongestRunMinutes, comfortableRunMinutes, easyPaceSecondsPerKm });
  const preferredFrequency = preferredFrequencyFor(draft.preferredTrainingFrequency) ?? (objective === 'finish' ? 2 : 3);
  const workload = selectWorkloadPlan({
    goalFamily,
    objective,
    availableDays: planning.constraints.availableDays.map((day) => day.weekday),
    preferredFrequency,
    runnerBand: observedLongestRunMinutes === null ? 'true_beginner' : 'established',
    startDate: planning.constraints.startDate,
    fixedEventDate: planning.constraints.fixedGoalDate,
    healthHeld: false,
    reassessmentHeld: false,
    qualityEligible: observedLongestRunMinutes !== null && draft.currentTrainingStatus === 'currently_training',
    projectedWeeks: Math.max(options.minimumWeeks ?? 0, projection.estimatedWeeks),
    dynamicDistance: true,
  });
  if (workload.kind === 'blocked' || workload.weeks === null) return blocked(...workload.reasonCodes);
  const scheduledProjection = workload.weeks > projection.estimatedWeeks
    ? projectDistanceLongRuns({ goalDistanceMeters, observedLongestRunMinutes, comfortableRunMinutes, easyPaceSecondsPerKm, scheduledWeeks: workload.weeks })
    : projection;
  const policy = buildEventDistanceSuccessorPolicy({ goalFamily, workloadPlan: workload, pacePrescription: pace, baseline: { weeklyMinutes: planning.evidence.weeklyMinutes, longestSessionMinutes: planning.evidence.longestSessionMinutes }, distanceProjection: scheduledProjection, easyBuildProgression: options.easyBuildProgression, easyStartMinutes: options.easyStartMinutes });
  const policyIssues = validateMultiDistancePolicy(policy);
  if (policyIssues.length) return blocked('invalid_candidate_policy', ...policyIssues);
  const weeks: { week: number; workouts: readonly ScheduledPolicyWorkout[]; recoveryWeek: boolean; taper: boolean }[] = [];
  for (const policyWeek of policy.weeks) {
    const scheduled = schedulePolicyWeek(policy, planning.constraints, policyWeek.week, { researchOnly: true });
    if (scheduled.kind === 'blocked') return blocked(...scheduled.reasonCodes);
    weeks.push({ week: policyWeek.week, workouts: scheduled.workouts, recoveryWeek: policyWeek.recoveryWeek, taper: policyWeek.taper });
  }
  return { kind: 'plan', goalFamily, title: `${workload.weeks}-week ${goalFamily === '5k' ? '5K' : goalFamily === '10k' ? '10K' : goalFamily === 'half_marathon' ? 'half-marathon' : 'marathon'} plan`, policy, weeks, validation: { valid: true, issues: [] } };
}

function workloadObjective(value: FitnessAssessmentDraft['trainingObjective']): WorkloadObjective | null {
  return value === 'finish' || value === 'improve_performance' ? value : null;
}

/**
 * A truthful non-ready state for event-distance preparation. These codes match
 * the return-readiness contract used by the half-marathon consumer so the same
 * saved answers do not produce a different blocker depending on goal family.
 */
function eventReadinessBlocker(draft: FitnessAssessmentDraft): string | null {
  if (draft.healthConcern || draft.interruption === 'health_related' || draft.interruptionReason === 'illness_or_injury') return 'health_review_required';
  if (draft.currentTrainingStatus === 'unknown') return 'current_training_context_unknown';
  return null;
}

function preferredFrequencyFor(value: FitnessAssessmentDraft['preferredTrainingFrequency']): number | null {
  if (value === 2 || value === 3 || value === 4) return value;
  return value === '5_plus' ? 3 : null;
}

function evaluationDateFor(createdAt: string, timezone: string): DateOnly | null {
  const local = runnerLocalDate(createdAt, timezone);
  if (local && isDateOnly(local)) return local;
  return null;
}

function positive(value: string): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function create10kCandidatePolicy(): MultiDistanceTrainingPolicy {
  // Running-only core sessions from the supplied conservative schedule. The
  // optional strength/cross-training columns are not silently converted into runs.
  const quality = [50, 62, 40, 71, 55, 62, 55, 74, 55, 55, 42, 30];
  const tempo = [45, 45, 45, 50, 55, 45, 50, 40, 50, 50, 40, 20];
  const easy = [23, 26, 36, 28, 27, 26, 28, 24, 28, 28, 28, 14];
  const long: (number | { eventMeters: number; label: string })[] = [40, 50, 50, { eventMeters: 5_000, label: '5K time trial or race' }, 60, 50, 60, { eventMeters: 8_000, label: '8K / 5-mile time trial or race' }, 60, 50, 40, { eventMeters: 10_000, label: '10K goal event' }];
  return policy('torto.10k.conservative', '1.0.0-review-candidate', '10k', quality.map((minutes, index) => {
    const week = index + 1;
    return {
      week, phase: phase(week, 12), recoveryWeek: [4, 8].includes(week), taper: week === 12,
      workouts: [
        timed('quality', minutes, 'Speed session including the source warm-up, work, recovery, and easy running.', 'RPE 7-8'),
        timed('tempo', tempo[index]!, 'Tempo session including source warm-up, sustained running, and easy running.', 'RPE 6-7'),
        timed('easy', easy[index]!, 'Easy running with the scheduled relaxed strides and recovery jogs.', 'easy'),
        typeof long[index] === 'number' ? timed('long', long[index], 'Long conversational run.', 'RPE 5') : event(`event-${week}`, long[index].eventMeters, `${long[index].label}. Include the source warm-up and cool-down.`),
      ],
    };
  }), ['nyrr-10k-conservative-v1']);
}

export function createMarathonCandidatePolicy(): MultiDistanceTrainingPolicy {
  // The source contains duration ranges. This conservative candidate uses the
  // lower bound and retains the range in the workout description for review.
  const optional = [20, 0, 20, 20, 20, 20, 40, 0, 40, 40, 45, 20, 45, 45, 45, 45, 0, 0];
  const quality = [20, 35, 30, 30, 40, 40, 40, 40, 40, 45, 45, 45, 40, 45, 45, 40, 40, 30];
  const easy = [30, 35, 30, 30, 30, 40, 40, 45, 30, 30, 45, 45, 45, 45, 45, 45, 30, 20];
  const long = [40, 50, 60, 60, 70, 80, 90, 60, 100, 110, 120, 90, 135, 150, 165, 75, 60, null];
  return policy('torto.marathon.conservative', '1.0.0-review-candidate', 'marathon', quality.map((minutes, index) => {
    const week = index + 1;
    const workouts: PolicyWorkout[] = [];
    if (optional[index]! > 0) workouts.push(timed('easy-a', optional[index]!, week >= 11 && week <= 16 ? 'Easy conversational running; source range is 45–60 minutes and this candidate uses its conservative lower bound.' : 'Easy conversational running.', 'easy'));
    workouts.push(timed('quality', minutes, week >= 11 && week <= 16 ? 'Controlled quality session; source range is 40/45–60 minutes and this candidate uses its conservative lower bound.' : 'Controlled quality session using the authored weekly duration.', 'controlled'));
    workouts.push(timed('easy-b', easy[index]!, week >= 11 && week <= 16 ? 'Regular conversational run; source range is 45–60 minutes and this candidate uses its conservative lower bound.' : 'Regular conversational run.', 'easy'));
    workouts.push(long[index] === null ? event('marathon-event', 42_195, 'Complete the marathon event at a self-selected effort.') : timed('long', long[index]!, 'Long conversational run.', 'easy'));
    return { week, phase: phase(week, 18), recoveryWeek: [8, 12, 16].includes(week), taper: week >= 16, workouts };
  }), ['nyrr-marathon-conservative-v1']);
}

function policy(id: string, version: string, goalFamily: GoalFamily, weeks: MultiDistanceTrainingPolicy['weeks'], sourceReferences: readonly string[], supportedFrequency: readonly number[] = [3, 4]): MultiDistanceTrainingPolicy {
  return { id, version, goalFamily, lifecycle: 'under_review', releaseAuthorized: false, supportedFrequency, minimumRecoveryDays: 0, availabilityTimeRequirement: 'not_collected', sourceReferences, requiredEvidence: ['current_weekly_minutes', 'current_longest_session_minutes', 'comfortable_run_minutes', 'current_capacity_confirmation', 'available_days'], missingCapabilities: ['final_trainer_hash_and_signature', 'automatic_adaptation'], weeks };
}

function timed(role: string, minutes: number, purpose: string, effort: string): PolicyWorkout {
  const target = { kind: 'duration_seconds' as const, value: minutes * 60 };
  return { slot: role, role: role.startsWith('easy') ? 'easy' : role, phase: 'training', purpose, target, protected: role === 'long', steps: [{ kind: 'work', instruction: purpose, purpose: role, effort, target, repeats: 1 }] };
}

function event(slot: string, distanceMeters: number, instruction: string): PolicyWorkout {
  const target = { kind: 'distance_meters' as const, value: distanceMeters };
  return { slot, role: 'event', phase: 'event', purpose: instruction, target, protected: true, steps: [{ kind: 'event', instruction, purpose: 'event', effort: null, target, repeats: 1 }] };
}

function phase(week: number, total: number): string { return week === total ? 'event' : week >= total - 2 ? 'taper' : week <= 4 ? 'base' : 'development'; }
