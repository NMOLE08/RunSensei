import { assessFitness } from '@/domain/assessment/assessFitness';
import type { FitnessAssessmentDraft } from '@/domain/assessment/types';
import type { HalfMarathonResearchSimulation, HalfMarathonSimulationWeek, HalfMarathonSuccessorBand } from '@/domain/planning/halfMarathonDraft';
import { assessDynamicHalfMarathonReadiness, type HalfMarathonReturnReadiness } from '@/domain/planning/halfMarathonReturnReadiness';
import { isDateOnly } from '@/domain/calendar/dateOnly';
import { localDateOnly } from '@/features/execution/viewModel';
import { normalizeCoachingEvidence } from '@/domain/coaching/normalizeEvidence';
import { paceEvidenceDraftForDynamicPlan } from '@/domain/coaching/currentPaceEvidence';
import { calculatePacePrescription } from '@/domain/coaching/paceCalculator';
import { projectDistanceLongRuns } from '@/domain/coaching/distanceLongRunProjection';
import { selectWorkloadPlan, type WorkloadObjective } from '@/domain/coaching/workloadEngine';
import { buildEventDistanceSuccessorPolicy } from '@/domain/coaching/eventDistanceSuccessorPolicy';
import { durationSeconds, policyReference, schedulePolicyWeek, validateMultiDistancePolicy } from '@/domain/planning/multiDistancePolicy';
import { buildMultiDistancePlanningInput } from './multiDistancePlanningInput';
import type { CurrentAccountPlanFacts } from './planFacts';

export type HalfMarathonEventCandidateResult =
  | Readonly<{ kind: 'candidate'; simulation: Extract<HalfMarathonResearchSimulation, { kind: 'simulation' }> }>
  | Readonly<{
    kind: 'blocked';
    reasonCodes: readonly string[];
    missingEvidence?: readonly string[];
    assessmentReasons?: readonly string[];
    readiness?: HalfMarathonReturnReadiness;
  }>;

/**
 * The event-preparation half-marathon simulation, extracted from the Plan
 * preview adapter so prepared-candidate persistence can reuse the exact same
 * freshness, readiness, scheduling, and validation rules.
 */
export function generateCurrentHalfMarathonEventCandidate(facts: CurrentAccountPlanFacts, evaluationDate?: string): HalfMarathonEventCandidateResult {
  const draft = facts.draft;
  if (!draft || draft.goal !== 'half_marathon') return { kind: 'blocked', reasonCodes: ['goal_not_half_marathon'] };
  if (!facts.assessment) return { kind: 'blocked', reasonCodes: ['onboarding_or_assessment_missing'] };
  const current = assessFitness(draft);
  if (facts.assessment.inputFingerprint !== current.inputFingerprint) return { kind: 'blocked', reasonCodes: ['assessment_outdated'], missingEvidence: current.missing, assessmentReasons: current.reasons };
  const readiness = assessDynamicHalfMarathonReadiness({
    currentTrainingStatus: draft.currentTrainingStatus,
    lastRunningDate: isDateOnly(draft.lastRunningDate) ? draft.lastRunningDate : null,
    interruptionReason: draft.interruptionReason,
    interruption: draft.interruption,
    healthConcern: draft.healthConcern,
    currentCapabilityConfirmedAt: isDateOnly(draft.currentCapabilityConfirmedAt) ? draft.currentCapabilityConfirmedAt : null,
    historical: {
      weeklyMinutes: numberOrNull(draft.weeklyMinutes),
      longestSessionMinutes: numberOrNull(draft.longestSessionMinutes),
      comfortableRunMinutes: numberOrNull(draft.comfortableRunMinutes),
      weeklyObservationDate: isDateOnly(draft.weeklyEvidenceConfirmedAt) ? draft.weeklyEvidenceConfirmedAt : null,
      longestSessionDate: isDateOnly(draft.longestSessionDate) ? draft.longestSessionDate : null,
    },
  });
  // A health hold or an unavailable return/foundation pathway is the honest
  // blocker even when the runner also lacks optional goal intent or historical
  // numbers. Do not ask them to fill evidence that cannot be used.
  if (readiness.state === 'health_review_required' || readiness.reasonCodes.includes('current_training_context_unknown')) {
    return { kind: 'blocked', reasonCodes: readiness.reasonCodes, readiness };
  }
  const objective = workloadObjective(draft.trainingObjective);
  if (objective === null) return { kind: 'blocked', reasonCodes: ['training_objective_required'] };
  if (current.code === 'insufficient_information') return { kind: 'blocked', reasonCodes: ['assessment_insufficient_information'], missingEvidence: current.missing, assessmentReasons: current.reasons };
  const planning = buildMultiDistancePlanningInput(draft, facts.assessment);
  if (planning.kind === 'blocked') return { kind: 'blocked', reasonCodes: planning.reasonCodes, missingEvidence: facts.assessment.missing, assessmentReasons: facts.assessment.reasons };
  if (planning.goalFamily !== 'half_marathon') return { kind: 'blocked', reasonCodes: ['goal_not_half_marathon'] };
  const asOfDate = (evaluationDate ?? localDateOnly()) as `${number}-${number}-${number}`;
  const evidence = normalizeCoachingEvidence(paceEvidenceDraftForDynamicPlan(draft), asOfDate);
  const pace = calculatePacePrescription({ evidence, targetTimeSeconds: positive(draft.targetTimeSeconds), targetDistanceMeters: 21_097.5, evaluationDate: asOfDate });
  const easyRange = pace.paceRanges.find((range) => range.label === 'easy');
  const easyPaceSecondsPerKm = easyRange ? (easyRange.minSecondsPerKm + easyRange.maxSecondsPerKm) / 2 : null;
  const observedLongestRunMinutes = draft.currentTrainingStatus === 'first_time_runner' || (draft.currentTrainingStatus === 'returning_after_break' && !draft.currentCapabilityConfirmedAt)
    ? null : planning.evidence.longestSessionMinutes;
  const comfortableRunMinutes = observedLongestRunMinutes === null ? null : planning.evidence.comfortableRunMinutes;
  const projection = projectDistanceLongRuns({ goalDistanceMeters: 21_097.5, observedLongestRunMinutes, comfortableRunMinutes, easyPaceSecondsPerKm });
  const preferredFrequency = preferredFrequencyFor(draft.preferredTrainingFrequency, objective);
  const workload = selectWorkloadPlan({
    goalFamily: 'half_marathon',
    objective,
    availableDays: planning.constraints.availableDays.map((day) => day.weekday),
    preferredFrequency,
    runnerBand: observedLongestRunMinutes === null ? 'true_beginner' : 'established',
    startDate: planning.constraints.startDate,
    fixedEventDate: planning.constraints.fixedGoalDate,
    healthHeld: false,
    reassessmentHeld: false,
    qualityEligible: observedLongestRunMinutes !== null && draft.currentTrainingStatus === 'currently_training',
    projectedWeeks: projection.estimatedWeeks,
    dynamicDistance: true,
  });
  if (workload.kind === 'blocked' || workload.weeks === null) return { kind: 'blocked', reasonCodes: workload.reasonCodes };
  const scheduledProjection = workload.weeks > projection.estimatedWeeks
    ? projectDistanceLongRuns({ goalDistanceMeters: 21_097.5, observedLongestRunMinutes, comfortableRunMinutes, easyPaceSecondsPerKm, scheduledWeeks: workload.weeks })
    : projection;
  const policy = buildEventDistanceSuccessorPolicy({ goalFamily: 'half_marathon', workloadPlan: workload, pacePrescription: pace, baseline: { weeklyMinutes: planning.evidence.weeklyMinutes, longestSessionMinutes: planning.evidence.longestSessionMinutes }, distanceProjection: scheduledProjection, easyBuildProgression: 'eight_percent' });
  const policyIssues = validateMultiDistancePolicy(policy);
  if (policyIssues.length) return { kind: 'blocked', reasonCodes: ['invalid_candidate_policy', ...policyIssues] };
  const weeks: HalfMarathonSimulationWeek[] = [];
  for (const policyWeek of policy.weeks) {
    const scheduled = schedulePolicyWeek(policy, planning.constraints, policyWeek.week, { researchOnly: true });
    if (scheduled.kind === 'blocked') return { kind: 'blocked', reasonCodes: scheduled.reasonCodes };
    const timedSeconds = scheduled.workouts.reduce((total, workout) => total + (durationSeconds(workout.steps) ?? 0), 0);
    const hasEvent = scheduled.workouts.some((workout) => workout.role === 'event');
    const long = scheduled.workouts.find((workout) => workout.role === 'long');
    const longSeconds = long ? durationSeconds(long.steps) : null;
    weeks.push({
      week: policyWeek.week,
      workouts: scheduled.workouts,
      ...(scheduled.warnings.length ? { warnings: scheduled.warnings } : {}),
      weeklyMinutes: hasEvent ? null : timedSeconds / 60,
      targetWeeklyMinutes: timedSeconds / 60,
      longRunMinutes: longSeconds === null ? null : longSeconds / 60,
      targetLongRunMinutes: longSeconds === null ? 0 : longSeconds / 60,
      recoveryWeek: policyWeek.recoveryWeek,
      taper: policyWeek.taper,
    });
  }
  const sessionCount = workload.sessionsPerWeek ?? policy.weeks[0]?.workouts.length ?? 1;
  const band: HalfMarathonSuccessorBand = objective === 'improve_performance'
    ? sessionCount >= 3 ? 'successor_performance_3_day' : sessionCount === 2 ? 'successor_performance_2_day' : 'successor_performance_1_day'
    : sessionCount >= 3 ? 'successor_finish_3_day' : sessionCount === 2 ? 'successor_finish_2_day' : 'successor_finish_1_day';
  const simulation: Extract<HalfMarathonResearchSimulation, { kind: 'simulation' }> = {
    researchOnly: true,
    productionEligible: false,
    kind: 'simulation',
    policy: { id: policy.id, version: policy.version, reviewStatus: 'draft' },
    band,
    selectionReasons: [`objective:${objective}`, `frequency:${workload.sessionsPerWeek}`, `duration:${workload.weeks}_weeks`],
    diagnostics: {
      policyReference: policyReference(policy),
      input: { weeklyMinutes: planning.evidence.weeklyMinutes, longestSessionMinutes: planning.evidence.longestSessionMinutes, comfortableRunMinutes: planning.evidence.comfortableRunMinutes, availableDays: planning.constraints.availableDays.length, fixedGoalDate: planning.constraints.fixedGoalDate, preparationWeeks: workload.weeks },
      evidence: [],
      // The dynamic draft has no age-based entry threshold. Historical
      // capacity is used only when confirmed as current by the runner.
      freshness: { evaluationDate: asOfDate, thresholdDays: 0, weeklyObservationDate: isDateOnly(draft.weeklyEvidenceConfirmedAt) ? draft.weeklyEvidenceConfirmedAt : null, longestSessionObservationDate: isDateOnly(draft.longestSessionDate) ? draft.longestSessionDate : null, weeklyEvidenceAgeDays: null, longestSessionEvidenceAgeDays: null, weeklyWindowDays: 28, comparability: 'separate_aggregate_and_session' },
      readiness: { state: readiness.state, policyReference: readiness.policyReference, lastRunningDate: readiness.context.lastRunningDate },
      nextApplicableRule: null,
      passedRules: ['assessment_current', 'dynamic_starting_capacity_selected', 'calendar_scheduled'],
      failedRules: [],
    },
    weeks,
    validation: { valid: true, issues: [] },
  };
  return { kind: 'candidate', simulation };
}

function numberOrNull(value: string) { const parsed = Number(value); return Number.isFinite(parsed) && parsed > 0 ? parsed : null; }
function positive(value: string) { const parsed = Number(value); return Number.isFinite(parsed) && parsed > 0 ? parsed : null; }
function workloadObjective(value: FitnessAssessmentDraft['trainingObjective']): WorkloadObjective | null { return value === 'finish' || value === 'improve_performance' ? value : null; }
function preferredFrequencyFor(value: FitnessAssessmentDraft['preferredTrainingFrequency'], objective: WorkloadObjective): number {
  if (value === 2 || value === 3 || value === 4) return value;
  return objective === 'finish' ? 2 : 3;
}
