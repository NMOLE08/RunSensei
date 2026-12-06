import { assessmentEvidenceFingerprint } from '@/domain/assessment/assessmentEvidence';
import { assessFitness } from '@/domain/assessment/assessFitness';
import type { GoalFamily } from '@/domain/planning/multiDistancePolicy';
import { assignmentForApprovedWorkout, matchesApprovedDynamicRelease, validateApprovedCalendar, type DynamicReleaseRow, type ApprovedCalendar } from '@/domain/planning/approvedDynamicRelease';
import type { Availability, LogicalSession, PlanSnapshot, RaceGoal, RunnerProfile } from '@/domain/training/entities';
import { FitnessAssessmentRepository } from '@/data/fitnessAssessmentRepository';
import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { TrainingRepository } from '@/data/repositories';
import { loadCurrentAccountPlanFacts } from './planAvailability';
import { resolvePreparedPlanCandidate, type PreparedPlanPayload } from './preparedPlanCandidate';
import { acquirePublicationAccount } from '@/services/account/publicationAccount';
import { supabase } from '@/services/auth/supabase';
import { syncAccountData } from '@/services/account/accountCloudBackup';
import { isDateOnly } from '@/domain/calendar/dateOnly';
import { matchesApprovedPaceRevisionRelease, type PaceRevisionReleaseRow } from '@/domain/planning/approvedPaceRevisionRelease';

type ReleaseRow = DynamicReleaseRow;
const actualDistance: Record<GoalFamily, number> = { '5k': 5000, '10k': 10000, half_marathon: 21097.5, marathon: 42195 };

async function loadRelease(goal: GoalFamily, policyId: string, policyVersion: string): Promise<ReleaseRow> {
  const isV42 = policyVersion === '4.2.0-draft';
  if (isV42) {
    const { data, error } = await supabase.from('dynamic_distance_pace_releases')
      .select('goal_family,goal_distance_m,policy_id,policy_version,packet_id,packet_digest,calendar_digest')
      .eq('goal_family', goal).maybeSingle();
    if (error || !data || data.policy_id !== policyId || !matchesApprovedPaceRevisionRelease(data as PaceRevisionReleaseRow, goal)) {
      throw new Error('This plan version has no verified release. Please update the app or try again online.');
    }
    return data as PaceRevisionReleaseRow;
  }
  const { data, error } = await supabase.from('dynamic_distance_releases')
    .select('goal_family,goal_distance_m,policy_id,policy_version,packet_id,packet_digest')
    .eq('goal_family', goal).maybeSingle();
  if (error || !data || !matchesApprovedDynamicRelease(data as ReleaseRow, goal, policyId, policyVersion)) {
    throw new Error('This plan version has no verified release. Please update the app or try again online.');
  }
  return data as ReleaseRow;
}

type Calendar = ApprovedCalendar;
function calendarFor(payload: PreparedPlanPayload): Calendar | null {
  if (payload.kind === 'event_distance' && payload.candidate.kind === 'plan') return {
    goal: payload.candidate.goalFamily, policyId: payload.candidate.policy.id,
    policyVersion: payload.candidate.policy.version, weeks: payload.candidate.weeks,
  };
  if (payload.kind === 'half_marathon' && payload.simulation.kind === 'simulation' && payload.simulation.validation.valid) return {
    goal: 'half_marathon', policyId: payload.simulation.policy.id,
    policyVersion: payload.simulation.policy.version, weeks: payload.simulation.weeks,
  };
  return null;
}

/** Only calendar structure is compared: presentation-only pace text may be refreshed. */
function calendarSignature(calendar: Calendar): string {
  return JSON.stringify(calendar.weeks.map(week => [week.week, week.workouts.map(w => [w.week, w.date, w.slot, w.role, w.phase, w.target, w.steps.map(s => [s.kind, s.instruction, s.purpose, s.effort, s.target, s.repeats])])]));
}

/** The owner release and exact coach packet are verified online before any active plan is saved. */
export async function activateApprovedDynamicDistancePlan(): Promise<{ snapshot: PlanSnapshot; cloudBackupPending: boolean }> {
  const lease = await acquirePublicationAccount();
  try {
    const facts = await loadCurrentAccountPlanFacts();
    await lease.assertCurrent();
    if (facts.ownerId !== lease.ownerId || !facts.draft || !facts.assessment || facts.activeSnapshot) throw new Error('Your plan or account changed. Reopen Plan and try again.');
    const draft = facts.draft;
    const fingerprint = assessmentEvidenceFingerprint(draft);
    if (!isDateOnly(draft.planStartDate) || (draft.goalDateFixed && !isDateOnly(draft.goalDate))) throw new Error('Review your plan and event dates before activation.');
    if (facts.assessment.inputFingerprint !== assessFitness(draft).inputFingerprint || facts.assessment.code !== 'eligible_for_policy_selection') throw new Error('Review your current starting point before activating a plan.');
    if (draft.healthConcern || draft.interruption === 'health_related' || draft.interruptionReason === 'illness_or_injury') throw new Error('A health concern needs review before activating a plan.');
    const saved = await resolvePreparedPlanCandidate(facts);
    if (saved.kind !== 'candidate' || saved.value.healthHold.active || saved.value.staleAgainstCurrentProfile.changed) throw new Error('Regenerate your plan from your current running profile first.');
    const candidate = saved.value;
    const calendar = calendarFor(candidate.payload);
    if (!calendar || !validateApprovedCalendar(calendar, draft.trainingObjective)
      || candidate.candidate.provenance.policyId !== calendar.policyId
      || candidate.candidate.provenance.policyVersion !== calendar.policyVersion) throw new Error('Regenerate this plan to get the approved workout structure.');
    const fresh = await resolvePreparedPlanCandidate(facts, { persist: false, nowDate: candidate.candidate.provenance.generatedOn, evaluationDate: candidate.candidate.provenance.generatedOn });
    const freshCalendar = fresh.kind === 'candidate' ? calendarFor(fresh.value.payload) : null;
    if (!freshCalendar || calendarSignature(freshCalendar) !== calendarSignature(calendar)) throw new Error('The plan generator changed. Regenerate this plan before activation.');
    const authorization = await loadRelease(calendar.goal, calendar.policyId, calendar.policyVersion);
    await lease.assertCurrent();
    const now = new Date().toISOString();
    const owner = lease.ownerId;
    const planId = `plan:dynamic:${owner}:${candidate.candidate.id}`;
    const revisionId = `revision:${planId}:initial`;
    const profileId = `profile:${planId}`;
    const goalId = `goal:${planId}`;
    const profile: RunnerProfile = { id: profileId, units: draft.units, trainingTimezone: draft.timezone, baselineJson: JSON.stringify({ assessmentFingerprint: fingerprint }), version: draft.schemaVersion, createdAt: now, updatedAt: now };
    const goal: RaceGoal = { id: goalId, profileId, mode: draft.goalDateFixed ? 'fixed_date' : 'flexible', distanceMeters: actualDistance[calendar.goal], raceDate: draft.goalDateFixed ? draft.goalDate as RaceGoal['raceDate'] : null, startDate: draft.planStartDate as RaceGoal['startDate'], version: 1, createdAt: now };
    const availability: Availability = { id: `availability:${planId}`, profileId, weekdayLimitsJson: JSON.stringify(draft.minuteLimits), preferredLongRunDay: draft.preferredLongDay, exceptionsJson: JSON.stringify(draft.unavailableDates.split(',').filter(Boolean)), version: 1, createdAt: now };
    const workouts = calendar.weeks.flatMap(week => week.workouts);
    const logicalSessions: LogicalSession[] = workouts.map(workout => ({ id: `logical:${planId}:${workout.date}:${workout.slot}`, planId, stableKey: `week-${workout.week}:${workout.date}:${workout.slot}`, createdAt: now }));
    const snapshot: PlanSnapshot = {
      plan: { id: planId, goalId, templateId: `${calendar.policyId}@${calendar.policyVersion}`, mode: 'real', activeRevisionId: null, recommendationState: 'active', validationFingerprint: fingerprint, createdAt: now },
      revision: { id: revisionId, planId, parentRevisionId: null, engineVersion: calendar.policyVersion === '4.2.0-draft' ? 'dynamic-distance-v4.2' : 'dynamic-distance-v4.1', templateVersion: calendar.policyVersion, ruleVersion: calendar.policyVersion, inputFingerprint: fingerprint, explanationJson: JSON.stringify({ generator: 'dynamic_distance', authorizationEvidence: { packetId: authorization.packet_id, digest: authorization.packet_digest }, ownerRelease: true, researchOnly: false, weeks: calendar.weeks.length }), createdAt: now },
      assignments: workouts.map((workout, index) => assignmentForApprovedWorkout(workout, planId, revisionId, logicalSessions[index]!)),
    };
    const database = await openAppDatabase();
    const repository = new TrainingRepository(database, owner);
    const result = await repository.publishInitialPlanOnce({ profile, goal, availability, snapshot, logicalSessions,
      event: { id: `audit:${planId}:initial`, actionType: 'approved_dynamic_plan_published', relatedIdsJson: JSON.stringify([planId, authorization.packet_id, authorization.packet_digest]), occurredAt: now },
      assertPublicationCurrent: async () => {
        await lease.assertCurrent();
        await loadRelease(calendar.goal, calendar.policyId, calendar.policyVersion);
        const latest = await new FitnessAssessmentRepository(database, owner).loadDraft();
        if (!latest || assessmentEvidenceFingerprint(latest) !== fingerprint) throw new Error('Your running profile changed during activation. Please try again.');
      },
    });
    await lease.assertCurrent();
    let cloudBackupPending = false;
    try { await syncAccountData(owner, true); } catch { cloudBackupPending = true; }
    return { snapshot: result.snapshot, cloudBackupPending };
  } finally { lease.dispose(); }
}
