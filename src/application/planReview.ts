import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { migrate } from '@/data/migrations';
import { TrainingRepository } from '@/data/repositories';
import { applyAdjustment } from '@/application/applyAdjustment';
import { refreshActivePlanReminders } from '@/application/reminderRefresh';
import { proposeAdjustment, type AdjustmentResult } from '@/domain/training/adjustment';
import { bundledTemplateCatalog } from '@/domain/training/templateCatalog';
import type { AdjustmentProposal, PlanSnapshot, UnitSystem } from '@/domain/training/entities';
import type { PlanningAvailability, PlanningGoal } from '@/domain/training/content';
import { localDateOnly } from '@/features/execution/viewModel';
import { requireActiveAccountId } from './localAccount';
import { FitnessAssessmentRepository } from '@/data/fitnessAssessmentRepository';
import type { FitnessAssessmentDraft } from '@/domain/assessment/types';
import { openingLongRunIssue, proposeActiveDistancePace, type ActiveDistancePaceProposal } from './activeDistancePaceProposal';
import { fingerprint } from '@/domain/context';
import { matchesApprovedPaceRevisionRelease, type PaceRevisionReleaseRow } from '@/domain/planning/approvedPaceRevisionRelease';
import { supabase } from '@/services/auth/supabase';
import { buildActiveDistancePaceRevision } from './buildActiveDistancePaceRevision';
import { syncAccountData } from '@/services/account/accountCloudBackup';

export interface PlanReviewView { snapshot: PlanSnapshot; result: AdjustmentResult; proposalId: string; units: UnitSystem; paceProposal?: ActiveDistancePaceProposal; paceRelease?: PaceRevisionReleaseRow | null; paceReleaseReady?: boolean; }

async function loadPaceRevisionRelease(goal: Extract<ActiveDistancePaceProposal, { kind: 'proposal' }>['candidate']['goalFamily']): Promise<PaceRevisionReleaseRow | null> {
  const { data, error } = await supabase.from('dynamic_distance_pace_releases')
    .select('goal_family,goal_distance_m,policy_id,policy_version,packet_id,packet_digest,calendar_digest')
    .eq('goal_family', goal).maybeSingle();
  return !error && !!data && matchesApprovedPaceRevisionRelease(data as PaceRevisionReleaseRow, goal) ? data as PaceRevisionReleaseRow : null;
}

type PaceProposal = Extract<ActiveDistancePaceProposal, { kind: 'proposal' }>;

function paceProposalExplanation(proposal: PaceProposal, releaseReady: boolean): string {
  const releaseNote = ' The revised training rule needs coach release before it can replace this approved plan.';
  switch (proposal.adaptation) {
    case 'comfort_baseline':
      return releaseReady
        ? 'The revised calendar starts the long run from your comfortable and longest-session answers.'
        : 'The opening long run exceeds the proposed comfortable-capacity start. The corrected calendar needs coach release before it can replace the saved plan.';
    case 'completed_long_run_pace': {
      const shortened = proposal.newWeekCount < proposal.oldWeekCount;
      const base = 'Two faster continuous completed long runs support an updated future pace.';
      const detail = shortened
        ? ' The revised future calendar is shorter.'
        : ' Future workout dates stay the same.';
      return releaseReady ? `${base}${detail}` : `${base}${detail}${releaseNote}`;
    }
    case 'completed_easy_run_pace':
      return releaseReady
        ? 'Recent completed easy runs support an updated future pace. Future workout dates stay the same.'
        : `Recent completed easy runs support an updated future pace. Future workout dates stay the same.${releaseNote}`;
    case 'slower_run_pace':
      return releaseReady
        ? 'A completed workout felt harder than expected, so future guidance slows while workout dates stay the same.'
        : `A completed workout felt harder than expected, so future guidance slows while workout dates stay the same.${releaseNote}`;
    case 'comfortable_distance':
      return releaseReady
        ? 'Your reported comfortable distance supports a new long-run progression. This is based on your report, not a measured pace.'
        : `Your reported comfortable distance supports a new long-run progression. This is based on your report, not a measured pace.${releaseNote}`;
    default:
      return releaseReady
        ? 'Reliable completed runs support updated easy pace and a revised future calendar.'
        : `A new pace and future calendar have been calculated.${releaseNote}`;
  }
}

async function review(repository: TrainingRepository, persist: boolean, draft: FitnessAssessmentDraft | null): Promise<PlanReviewView> {
  const execution = await repository.getActiveExecution(); if (!execution) throw new Error('No active plan is available for review.'); const { snapshot } = execution;
  if (snapshot.plan.mode === 'real') {
    if (!snapshot.revision.engineVersion.startsWith('dynamic-distance-')) throw new Error('Reviewed adjustment content is not available for this plan.');
    const inputs = await repository.getReviewInputs(snapshot);
    const today = localDateOnly() as `${number}-${number}-${number}`;
    let effectiveDraft = draft;
    let goalMismatchReason: string | null = null;
    if (draft && inputs.goal) {
      effectiveDraft = {
        ...draft,
        goalDate: inputs.goal.raceDate ?? '',
        goalDateFixed: inputs.goal.mode === 'fixed_date',
      };
      const expectedMeters: Record<string, number> = { '5k': 5000, '10k': 10000, half_marathon: 21097.5, marathon: 42195 };
      const expected = expectedMeters[draft.goal];
      if (typeof expected === 'number' && Math.abs(inputs.goal.distanceMeters - expected) >= 1) {
        goalMismatchReason = `The saved plan distance (${inputs.goal.distanceMeters} m) does not match this profile goal (${draft.goal}).`;
      }
    }
    const paceProposal: ActiveDistancePaceProposal = goalMismatchReason
      ? { kind: 'no_evidence', reason: goalMismatchReason }
      : effectiveDraft && snapshot.plan.recommendationState !== 'health_hold'
      ? proposeActiveDistancePace({ snapshot, draft: effectiveDraft, logs: inputs.logs, resolutions: inputs.resolutions, today })
      : { kind: 'no_evidence' as const, reason: 'A current running profile is needed for pace review.' };
    const openingIssue = !goalMismatchReason && effectiveDraft && !inputs.resolutions.length ? openingLongRunIssue(snapshot, effectiveDraft, today) : null;
    const paceRelease = paceProposal.kind === 'proposal' ? await loadPaceRevisionRelease(paceProposal.candidate.goalFamily) : null;
    const paceReleaseReady = paceRelease !== null;
    const inputFingerprint = fingerprint({ revision: snapshot.revision.id, logs: inputs.logs.map((log) => [log.id, log.previousVersionId]),
      resolutions: inputs.resolutions.map((item) => item.eventId), today, paceProposal, paceReleaseReady });
    const result: AdjustmentResult = snapshot.plan.recommendationState === 'health_hold' || (paceProposal.kind === 'blocked' && paceProposal.reasonCodes.includes('health_review_required'))
      ? { kind: 'unsupported', reasonCodes: ['health_hold'], explanation: 'A health concern needs review before training continues.', targetDateEffect: null, keepCurrentAllowed: false, inputFingerprint }
      : openingIssue && paceProposal.kind !== 'proposal'
      ? { kind: 'unsupported', reasonCodes: ['no_change_needed'], explanation: `The saved ${openingIssue.currentMinutes}-minute opening long run exceeds the proposed ${openingIssue.suggestedMinutes}-minute start. A corrected calendar could not be generated from the current dates and training availability. Review those inputs before training.`, targetDateEffect: null, keepCurrentAllowed: false, inputFingerprint }
      : paceProposal.kind === 'proposal' && (paceProposal as PaceProposal).adaptation === 'comfort_baseline' && !paceReleaseReady
      ? { kind: 'unsupported', reasonCodes: ['no_change_needed'], explanation: paceProposalExplanation(paceProposal as PaceProposal, false), targetDateEffect: null, keepCurrentAllowed: false, inputFingerprint }
      : paceProposal.kind === 'proposal' && paceReleaseReady
      ? { kind: 'proposal', reasonCodes: ['no_change_needed'], before: snapshot.assignments.filter((item) => item.plannedDate >= paceProposal.cutover),
        after: [], constraints: [], explanation: paceProposalExplanation(paceProposal as PaceProposal, true),
        targetDateEffect: null, keepCurrentAllowed: false, inputFingerprint }
      : { kind: 'no_change', reasonCodes: paceProposal.kind === 'no_evidence' && paceProposal.reasonCode ? [paceProposal.reasonCode] : ['no_change_needed'], before: [], after: [], constraints: [],
        explanation: paceProposal.kind === 'proposal'
          ? paceProposalExplanation(paceProposal as PaceProposal, false)
          : paceProposal.kind === 'blocked'
          ? 'The updated schedule could not fit your current goal or availability. Your current calendar stays the same.'
          : paceProposal.reason,
        targetDateEffect: null, keepCurrentAllowed: true, inputFingerprint };
    const proposalId = `review:${snapshot.plan.id}:${inputFingerprint}`;
    if (persist) await repository.saveReviewState({ planId: snapshot.plan.id, proposalId, resultJson: JSON.stringify(result), inputFingerprint, reminderError: null, updatedAt: new Date().toISOString() });
    return { snapshot, result, proposalId, units: execution.units, paceProposal, paceRelease, paceReleaseReady };
  }
  const content = bundledTemplateCatalog.resolve(snapshot.plan.templateId, snapshot.revision.templateVersion, snapshot.revision.ruleVersion);
  if (content.kind === 'unavailable') throw new Error(content.message);
  const inputs = await repository.getReviewInputs(snapshot); if (!inputs.goal || !inputs.availability) throw new Error('Goal or availability information is missing. Complete your profile before reassessment.');
  const availability: PlanningAvailability = { weekdayMinuteLimits: JSON.parse(inputs.availability.weekdayLimitsJson) as Record<number, number>, preferredLongRunDay: inputs.availability.preferredLongRunDay, unavailableDates: JSON.parse(inputs.availability.exceptionsJson) as `${number}-${number}-${number}`[] };
  const goal: PlanningGoal = { mode: inputs.goal.mode, startDate: inputs.goal.startDate, raceDate: inputs.goal.raceDate, distanceMeters: inputs.goal.distanceMeters };
  const result = proposeAdjustment({ snapshot, logs: inputs.logs, resolutions: inputs.resolutions, availability, goal, policy: content.policy, today: localDateOnly() as `${number}-${number}-${number}` }); const proposalId = `review:${snapshot.plan.id}:${result.inputFingerprint}`;
  if (persist) { const proposal: AdjustmentProposal = { id: proposalId, planId: snapshot.plan.id, baseRevisionId: snapshot.revision.id, inputFingerprint: result.inputFingerprint, reasonsJson: JSON.stringify(result.reasonCodes), diffJson: JSON.stringify({ result, evidence: { activityIds: inputs.logs.map((log) => log.id), resolutionEventIds: inputs.resolutions.map((resolution) => resolution.eventId), templateId: snapshot.plan.templateId, templateVersion: snapshot.revision.templateVersion, policyId: content.policy.id, policyVersion: snapshot.revision.ruleVersion } }), constraintsJson: JSON.stringify(result.kind === 'unsupported' ? [] : result.constraints), targetDateEffect: result.targetDateEffect, status: 'pending', createdAt: new Date().toISOString() }; await repository.saveProposal(proposal); await repository.saveReviewState({ planId: snapshot.plan.id, proposalId, resultJson: JSON.stringify(result), inputFingerprint: result.inputFingerprint, reminderError: null, updatedAt: new Date().toISOString() }); }
  return { snapshot, result, proposalId, units: execution.units };
}

export async function loadPlanReviewOnDevice(): Promise<PlanReviewView> { const ownerId = await requireActiveAccountId(); const database = await openAppDatabase(); await migrate(database, new Date().toISOString()); const draft = await new FitnessAssessmentRepository(database, ownerId).loadDraft(); return review(new TrainingRepository(database, ownerId), true, draft); }

export async function confirmPlanReviewOnDevice(expectedFingerprint: string): Promise<{ changed: boolean; reminderWarning: string | null }> {
  const ownerId = await requireActiveAccountId(); const database = await openAppDatabase(); await migrate(database, new Date().toISOString()); const repository = new TrainingRepository(database, ownerId); const draft = await new FitnessAssessmentRepository(database, ownerId).loadDraft(); const current = await review(repository, false, draft); if (current.result.inputFingerprint !== expectedFingerprint) throw new Error('New activity changed this review. Refresh before confirming.');
  if (current.result.kind === 'unsupported') throw new Error('This plan cannot resume automatically. Review the stated issue first.');
  if (current.result.kind === 'no_change') await repository.markPlanValidated({ planId: current.snapshot.plan.id, expectedRevisionId: current.snapshot.revision.id, expectedFingerprint: current.snapshot.plan.validationFingerprint, validatedFingerprint: current.result.inputFingerprint, proposalId: current.proposalId, event: { id: `review-confirmed:${current.result.inputFingerprint}`, actionType: 'plan_revalidated', relatedIdsJson: JSON.stringify([current.snapshot.plan.id, current.snapshot.revision.id]), occurredAt: new Date().toISOString() } });
  else if (current.snapshot.plan.mode === 'real') {
    if (current.paceProposal?.kind !== 'proposal' || !current.paceReleaseReady) {
      throw new Error('The revised training rule has not been released for this distance.');
    }
    const release = await loadPaceRevisionRelease(current.paceProposal.candidate.goalFamily);
    if (!release) throw new Error('The revised training rule release changed. Refresh the review.');
    const revised = buildActiveDistancePaceRevision(current.snapshot, current.paceProposal, release, new Date().toISOString());
    const applied = await repository.applyValidatedRevision({ snapshot: revised.snapshot, logicalSessions: revised.logicalSessions,
      expectedRevisionId: current.snapshot.revision.id, expectedFingerprint: current.snapshot.plan.validationFingerprint,
      event: revised.event, proposalId: current.proposalId });
    if (!applied) throw new Error('This pace revision was already applied. Refresh the plan.');
    try { await syncAccountData(ownerId, true); } catch { /* A local revision remains usable offline. */ }
  } else await applyAdjustment(repository, current.snapshot, current.result, current.result.inputFingerprint, new Date().toISOString(), current.proposalId);
  try { await refreshActivePlanReminders(repository); return { changed: current.result.kind === 'proposal', reminderWarning: null }; } catch { return { changed: current.result.kind === 'proposal', reminderWarning: 'The plan was saved, but reminders could not be refreshed. You can retry from this screen.' }; }
}
