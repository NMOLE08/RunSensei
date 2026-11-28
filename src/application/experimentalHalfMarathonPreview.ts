import { loadCurrentAccountPlanFacts } from './planAvailability';
import type { HalfMarathonResearchSimulation } from '@/domain/planning/halfMarathonDraft';
import { assessFitness } from '@/domain/assessment/assessFitness';
import { generateCurrentFoundationProgram as generateFoundationProgram } from '@/domain/planning/foundationProgram';
import { nextMondayOnOrAfter } from '@/domain/planning/runnerConstraints';
import { isDateOnly } from '@/domain/calendar/dateOnly';
import type { HalfMarathonReturnReadiness } from '@/domain/planning/halfMarathonReturnReadiness';
import { previewIdentityFor, type PlanPreviewIdentity } from './planPreviewIdentity';
import { generateCurrentHalfMarathonEventCandidate } from './halfMarathonEventCandidate';

export type CurrentExperimentalHalfMarathonPreview = HalfMarathonResearchSimulation | ReturnType<typeof generateFoundationProgram> | { kind: 'unavailable'; reasonCodes: readonly string[]; missingEvidence?: readonly string[]; assessmentReasons?: readonly string[]; readiness?: HalfMarathonReturnReadiness; researchOnly: true; productionEligible: false };
export type CurrentExperimentalHalfMarathonPreviewResponse = Readonly<{
  value: CurrentExperimentalHalfMarathonPreview;
  previewContext: PlanPreviewIdentity;
  source: 'half_marathon' | 'foundation' | 'not_applicable';
}>;

/** Account-scoped read-only draft preview. It never creates a Plan or assignment. */
export async function openCurrentExperimentalHalfMarathonPreview(evaluationDate?: string): Promise<CurrentExperimentalHalfMarathonPreview> {
  return (await openCurrentExperimentalHalfMarathonPreviewWithProvenance(evaluationDate)).value;
}

/**
 * Returns the candidate together with the exact account-local facts used to
 * generate it. Consumers must compare this provenance with their requested
 * Plan context before rendering research content.
 */
export async function openCurrentExperimentalHalfMarathonPreviewWithProvenance(evaluationDate?: string): Promise<CurrentExperimentalHalfMarathonPreviewResponse> {
  const facts = await loadCurrentAccountPlanFacts();
  const previewContext = previewIdentityFor(facts.ownerId, facts.draft, new Date().toISOString(), evaluationDate ?? null, facts.pathwayIntent);
  const unavailable = (reasonCodes: readonly string[], source: CurrentExperimentalHalfMarathonPreviewResponse['source'], extra: Omit<Extract<CurrentExperimentalHalfMarathonPreview, { kind: 'unavailable' }>, 'kind' | 'reasonCodes' | 'researchOnly' | 'productionEligible'> = {}) => ({ value: { kind: 'unavailable' as const, reasonCodes, researchOnly: true as const, productionEligible: false as const, ...extra }, previewContext, source });
  if (!facts.draft) return unavailable(['onboarding_or_assessment_missing'], 'not_applicable');
  // A confirmation says the evidence is current; it is not a runner's choice
  // to leave half-marathon event preparation for a foundation programme. For
  // 21K, only the durable pathway intent selects Foundation. Older 5K/10K/42K
  // foundation research still keeps its confirmation-based compatibility path.
  const foundationRequested = facts.pathwayIntent?.choice === 'foundation'
    || (facts.draft.goal !== 'half_marathon' && !facts.pathwayIntent && isDateOnly(facts.draft.foundationEvidenceConfirmedAt ?? ''));
  const source = foundationRequested ? 'foundation' as const : facts.draft.goal === 'half_marathon' ? 'half_marathon' as const : 'not_applicable' as const;
  if (facts.draft.goal !== 'half_marathon' && !foundationRequested) return unavailable(['goal_not_half_marathon'], source);
  if (!facts.assessment) return unavailable(['onboarding_or_assessment_missing'], source);
  const current = assessFitness(facts.draft);
  if (facts.assessment.inputFingerprint !== current.inputFingerprint) return unavailable(['assessment_outdated'], source, { missingEvidence: current.missing, assessmentReasons: current.reasons });
  if (foundationRequested) {
    const d = facts.draft;
    if (d.goal === 'habit') return unavailable(['goal_policy_family_not_authored'], 'not_applicable');
    if (d.currentTrainingStatus === 'unknown') return unavailable(['current_training_context_unknown'], 'foundation');
    if (!isDateOnly(d.planStartDate)) return unavailable(['invalid_plan_start_date'], 'foundation');
    if (d.goalDateFixed && !isDateOnly(d.goalDate)) return unavailable(['invalid_goal_date'], 'foundation');
    if (d.interruption === 'unknown') return unavailable(['recent_interruption_required'], 'foundation');
    if (d.currentTrainingStatus === 'currently_training' && d.interruption !== 'none' && d.interruption !== 'health_related') return unavailable(['conflicting_current_training_context'], 'foundation');
    const foundationEvidenceConfirmed = isDateOnly(d.foundationEvidenceConfirmedAt ?? '');
    return { value: generateFoundationProgram({ context: d.currentTrainingStatus, currentWeeklyRunningSeconds: numberOrNull(d.weeklyMinutes) === null ? null : Number(d.weeklyMinutes) * 60, currentContinuousRunningSeconds: numberOrNull(d.comfortableRunMinutes) === null ? null : Number(d.comfortableRunMinutes) * 60, currentEvidenceConfirmed: foundationEvidenceConfirmed, comfortableWalkingConfirmed: foundationEvidenceConfirmed, demonstratedAfterBreak: d.foundationPostBreakConfirmed === true, requestedFrequency: d.foundationFrequency ?? null, healthConcern: d.healthConcern, healthRelatedInterruption: d.interruption === 'health_related' || d.interruptionReason === 'illness_or_injury' }, { ownerId: facts.ownerId, goalFamily: d.goal, startDate: nextMondayOnOrAfter(d.planStartDate), fixedGoalDate: d.goalDateFixed ? d.goalDate as `${number}-${number}-${number}` : null, availableDays: d.trainingDays.map(weekday => ({ weekday, maxMinutes: numberOrNull(d.minuteLimits[weekday] ?? ''), confirmedByRunner: d.minuteLimitConfirmedDays.includes(weekday) })), unavailableDates: d.unavailableDates.split(',').map(value => value.trim()).filter(isDateOnly), preferredLongRunDay: d.preferredLongDay }), previewContext, source: 'foundation' };
  }
  const candidate = generateCurrentHalfMarathonEventCandidate(facts, evaluationDate);
  if (candidate.kind === 'candidate') return { value: candidate.simulation, previewContext, source: 'half_marathon' };
  return unavailable(candidate.reasonCodes, 'half_marathon', { missingEvidence: candidate.missingEvidence, assessmentReasons: candidate.assessmentReasons, readiness: candidate.readiness });
}

function numberOrNull(value: string) { const parsed = Number(value); return Number.isFinite(parsed) && parsed > 0 ? parsed : null; }
