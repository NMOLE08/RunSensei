import { assessFitness } from '@/domain/assessment/assessFitness';
import type { FitnessAssessmentDraft } from '@/domain/assessment/types';
import type { HalfMarathonResearchSimulation, HalfMarathonSimulationWeek, HalfMarathonSuccessorBand } from '@/domain/planning/halfMarathonDraft';
import { assessHalfMarathonReturnReadiness, type HalfMarathonReturnReadiness } from '@/domain/planning/halfMarathonReturnReadiness';
import { isDateOnly } from '@/domain/calendar/dateOnly';
import { localDateOnly } from '@/features/execution/viewModel';
import { normalizeCoachingEvidence } from '@/domain/coaching/normalizeEvidence';
import { calculatePacePrescription } from '@/domain/coaching/paceCalculator';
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
  const readiness = assessHalfMarathonReturnReadiness({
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
  if (readiness.state === 'health_review_required' || readiness.state === 'returning_after_break' || readiness.state === 'first_time_runner' || readiness.reasonCodes.includes('current_training_context_unknown')) {
    return { kind: 'blocked', reasonCodes: readiness.reasonCodes, readiness };
  }
  const objective = workloadObjective(draft.trainingObjective);
  if (objective === null) return { kind: 'blocked', reasonCodes: ['training_objective_required'] };
  if (current.code === 'insufficient_information') return { kind: 'blocked', reasonCodes: ['assessment_insufficient_information'], missingEvidence: current.missing, assessmentReasons: current.reasons };
  if (readiness.state !== 'ready_for_supported_preparation') return { kind: 'blocked', reasonCodes: readiness.reasonCodes, readiness };
  const planning = buildMultiDistancePlanningInput(draft, facts.assessment);
  if (planning.kind === 'blocked') return { kind: 'blocked', reasonCodes: planning.reasonCodes, missingEvidence: facts.assessment.missing, assessmentReasons: facts.assessment.reasons };
  if (planning.goalFamily !== 'half_marathon') return { kind: 'blocked', reasonCodes: ['goal_not_half_marathon'] };
  const entry = entryBlockers(objective, planning.evidence.weeklyMinutes, planning.evidence.longestSessionMinutes, planning.evidence.comfortableRunMinutes, planning.constraints.availableDays.length);
  if (entry.length) return { kind: 'blocked', reasonCodes: entry };
  const preferredFrequency = preferredFrequencyFor(draft.preferredTrainingFrequency, objective);
  const workload = selectWorkloadPlan({
    goalFamily: 'half_marathon',
    objective,
    availableDays: planning.constraints.availableDays.map((day) => day.weekday),
    preferredFrequency,
    runnerBand: 'established',
    startDate: planning.constraints.startDate,
    fixedEventDate: planning.constraints.fixedGoalDate,
    healthHeld: false,
    reassessmentHeld: false,
    qualityEligible: true,
  });
  if (workload.kind === 'blocked') return { kind: 'blocked', reasonCodes: workload.reasonCodes };
  const asOfDate = (evaluationDate ?? localDateOnly()) as `${number}-${number}-${number}`;
  const evidence = normalizeCoachingEvidence(draft, asOfDate);
  const pace = calculatePacePrescription({ evidence, targetTimeSeconds: positive(draft.targetTimeSeconds), targetDistanceMeters: 21_097.5, evaluationDate: asOfDate });
  const policy = buildEventDistanceSuccessorPolicy({ goalFamily: 'half_marathon', workloadPlan: workload, pacePrescription: pace });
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
  const band: HalfMarathonSuccessorBand = objective === 'improve_performance'
    ? 'successor_performance_3_day'
    : workload.sessionsPerWeek === 3
      ? 'successor_finish_3_day'
      : 'successor_finish_2_day';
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
      // Zero denotes that the successor relies on the separate current-capacity
      // confirmation contract rather than expiring a prepared plan by age.
      freshness: { evaluationDate: asOfDate, thresholdDays: 0, weeklyObservationDate: isDateOnly(draft.weeklyEvidenceConfirmedAt) ? draft.weeklyEvidenceConfirmedAt : null, longestSessionObservationDate: isDateOnly(draft.longestSessionDate) ? draft.longestSessionDate : null, weeklyEvidenceAgeDays: null, longestSessionEvidenceAgeDays: null, weeklyWindowDays: 28, comparability: 'separate_aggregate_and_session' },
      readiness: { state: readiness.state, policyReference: readiness.policyReference, lastRunningDate: readiness.context.lastRunningDate },
      nextApplicableRule: null,
      passedRules: ['assessment_current', 'return_readiness_supported', 'entry_evidence_supported', 'calendar_scheduled'],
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
function entryBlockers(objective: WorkloadObjective, weekly: number | null, longest: number | null, comfortable: number | null, days: number): string[] {
  const reasons: string[] = [];
  if (weekly === null || weekly < 90) reasons.push('weekly_running_below_candidate_entry');
  if (longest === null || longest < 40) reasons.push('longest_session_below_candidate_entry');
  if (comfortable === null || comfortable < 20) reasons.push('comfortable_running_below_candidate_entry');
  if (days < (objective === 'finish' ? 2 : 3)) reasons.push('insufficient_training_days');
  return reasons;
}
