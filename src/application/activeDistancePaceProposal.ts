import { addCalendarDays } from '@/domain/calendar/operations';
import { nextMondayOnOrAfter } from '@/domain/planning/runnerConstraints';
import { assessFitness } from '@/domain/assessment/assessFitness';
import type { FitnessAssessmentDraft } from '@/domain/assessment/types';
import type { ActivityLog, PlanSnapshot, SessionAssignment, SessionResolution } from '@/domain/training/entities';
import { decodePrescription } from '@/domain/training/prescription';
import { decodeWorkoutFeedback } from '@/domain/training/feedback';
import { meetsPrescriptionTarget } from '@/domain/training/trackedOutcome';
import { fingerprint } from '@/domain/context';
import { firstLongRunFromCapacity } from '@/domain/coaching/distanceLongRunProjection';
import { selectSessionAdaptation } from '@/domain/coaching/sessionAdaptationEvidence';
import { generateEventDistanceCandidate } from './eventDistanceCandidate';

type DateOnly = `${number}-${number}-${number}`;
type Proposal = Extract<ReturnType<typeof generateEventDistanceCandidate>, { kind: 'plan' }>;
type Candidate = Pick<Proposal, 'goalFamily' | 'weeks'> & { policy: { version: string } };
type PaceAdaptation = 'completed_easy_run_pace' | 'comfort_baseline' | 'completed_long_run_pace' | 'slower_run_pace' | 'comfortable_distance';
type DistanceGoalFamily = '5k' | '10k' | 'half_marathon' | 'marathon';

export type ActiveDistancePaceProposal =
  | { kind: 'no_evidence'; reason: string; reasonCode?: 'harder_than_expected' }
  | { kind: 'unchanged'; reason: string; paceSecondsPerKm: number }
  | { kind: 'blocked'; reasonCodes: readonly string[]; paceSecondsPerKm: number | null }
  | { kind: 'proposal'; adaptation: PaceAdaptation; candidate: Candidate; frozen: readonly SessionAssignment[]; cutover: DateOnly; sourceLogIds: readonly string[]; oldEasyPaceSecondsPerKm: number | null; newEasyPaceSecondsPerKm: number; oldWeekCount: number; newWeekCount: number; inputFingerprint: string; paceOnlyAssignments?: readonly SessionAssignment[] };

/** A future-only proposal. It never changes a saved assignment or grants release authority. */
export function proposeActiveDistancePace(input: {
  snapshot: PlanSnapshot;
  draft: FitnessAssessmentDraft;
  logs: readonly ActivityLog[];
  resolutions: readonly SessionResolution[];
  today: DateOnly;
}): ActiveDistancePaceProposal {
  const { snapshot, draft, logs, resolutions, today } = input;
  if (snapshot.plan.mode !== 'real' || !snapshot.revision.engineVersion.startsWith('dynamic-distance-')) {
    return { kind: 'no_evidence', reason: 'This is not a dynamic distance plan.' };
  }
  if (snapshot.plan.recommendationState === 'health_hold' || draft.healthConcern || draft.interruption === 'health_related' || draft.interruptionReason === 'illness_or_injury') {
    return { kind: 'blocked', reasonCodes: ['health_review_required'], paceSecondsPerKm: null };
  }
  if (!snapshot.assignments.some((item) => item.plannedDate > today)) {
    return { kind: 'no_evidence', reason: 'There are no future workouts to revise.' };
  }
  const openingCorrection = proposeOpeningLongRunCorrection(snapshot, draft, resolutions, today);
  if (openingCorrection) return openingCorrection;

  const superseded = new Set(logs.map((log) => log.previousVersionId));
  const currentLogs = new Map<string, ActivityLog>();
  for (const log of [...logs].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))) {
    if (log.sessionId && !superseded.has(log.id) && !currentLogs.has(log.sessionId)) currentLogs.set(log.sessionId, log);
  }

  const decision = selectSessionAdaptation({ assignments: snapshot.assignments, currentLogs, resolutions, today });
  if (decision.kind === 'none') {
    return {
      kind: 'no_evidence',
      ...(decision.harder ? { reasonCode: 'harder_than_expected' as const } : {}),
      reason: decision.reason,
    };
  }

  const goalFamily = narrowedDistanceGoal(draft.goal);
  if (!goalFamily) {
    return { kind: 'no_evidence', reason: 'This goal is not eligible for a pace revision.' };
  }

  const sourceLogIds = decision.sourceLogIds;
  if (sourceLogIdsAlreadyUsed(snapshot.revision.explanationJson, sourceLogIds)) {
    return { kind: 'no_evidence', reason: 'The latest feedback has already been used for a pace revision.' };
  }

  const resolvedIds = new Set(resolutions.map((item) => item.sessionId));
  const lastRecordedDate = snapshot.assignments.filter((item) => resolvedIds.has(item.logicalSessionId)).map((item) => item.plannedDate).sort().at(-1);
  const freezeThrough = lastRecordedDate && lastRecordedDate > today ? lastRecordedDate : today;
  const cutover = nextMondayOnOrAfter(addCalendarDays(freezeThrough, 1)) as DateOnly;
  const frozen = snapshot.assignments.filter((item) => item.plannedDate < cutover);
  const future = snapshot.assignments.filter((item) => item.plannedDate >= cutover);
  if (!future.length) return { kind: 'no_evidence', reason: 'There are no future workouts to revise.' };

  const oldEasy = currentEasyPace(snapshot.assignments, today) ?? 480;
  const oldWeekCount = Math.max(0, ...snapshot.assignments.map((item) => decodePrescription(item.prescriptionJson)?.week ?? 0));
  const frozenWeekCount = new Set(frozen.map((item) => decodePrescription(item.prescriptionJson)?.week).filter((value): value is number => typeof value === 'number')).size;

  const makePaceOnly = (
    adaptation: 'completed_easy_run_pace' | 'completed_long_run_pace' | 'slower_run_pace',
    newEasyPaceSecondsPerKm: number,
  ): ActiveDistancePaceProposal => {
    const changed = scaledFutureAssignments(future, oldEasy, newEasyPaceSecondsPerKm);
    if (!changed.length) return { kind: 'no_evidence', reason: 'No pace revision is needed right now.' };
    const changedById = new Map(changed.map((item) => [item.id, item]));
    return {
      kind: 'proposal',
      adaptation,
      candidate: { goalFamily, policy: { version: snapshot.revision.ruleVersion }, weeks: [] },
      frozen,
      cutover,
      sourceLogIds,
      oldEasyPaceSecondsPerKm: oldEasy,
      newEasyPaceSecondsPerKm,
      oldWeekCount,
      newWeekCount: oldWeekCount,
      paceOnlyAssignments: future.map((item) => changedById.get(item.id) ?? item),
      inputFingerprint: fingerprint({
        revision: snapshot.revision.id,
        adaptation,
        pace: newEasyPaceSecondsPerKm,
        logs: sourceLogIds,
        cutover,
        changed: changed.map((item) => [item.id, item.prescriptionJson]),
      }),
    };
  };

  if (decision.kind === 'comfortable_distance') {
    const observedLongestRunMinutes = Math.max(1, (decision.meters * oldEasy) / 60000);
    const latestEasy = latestEasyDurationAnchor(snapshot.assignments, currentLogs, resolutions, today);
    const restarted: FitnessAssessmentDraft = { ...draft, planStartDate: cutover };
    const assessment = assessFitness(restarted, `${today}T12:00:00.000Z`);
    const candidate = generateEventDistanceCandidate(restarted, assessment, {
      completedEasyPaceSecondsPerKm: oldEasy,
      observedLongestRunMinutes,
      easyStartMinutes: latestEasy ?? undefined,
      easyBuildProgression: 'eight_percent',
      minimumWeeks: Math.max(0, oldWeekCount - frozenWeekCount),
    });
    if (!candidate || candidate.kind === 'blocked') {
      return { kind: 'blocked', reasonCodes: candidate?.reasonCodes ?? ['unsupported_goal'], paceSecondsPerKm: oldEasy };
    }
    return {
      kind: 'proposal',
      adaptation: 'comfortable_distance',
      candidate: { goalFamily: candidate.goalFamily, policy: { version: candidate.policy.version }, weeks: candidate.weeks },
      frozen,
      cutover,
      sourceLogIds,
      oldEasyPaceSecondsPerKm: oldEasy,
      newEasyPaceSecondsPerKm: oldEasy,
      oldWeekCount,
      newWeekCount: frozenWeekCount + candidate.weeks.length,
      inputFingerprint: fingerprint({
        revision: snapshot.revision.id,
        adaptation: 'comfortable_distance',
        pace: oldEasy,
        logs: sourceLogIds,
        cutover,
        candidate: candidate.weeks.map((week) => week.workouts.map((workout) => [workout.date, workout.slot, workout.target])),
      }),
    };
  }

  const newEasy = decision.secondsPerKm;
  if (!Number.isFinite(newEasy) || newEasy <= 0) {
    return { kind: 'no_evidence', reason: 'No pace revision is needed right now.' };
  }
  const slower = newEasy > oldEasy;
  if (Math.abs(newEasy - oldEasy) / oldEasy < 0.03) {
    return { kind: 'unchanged', reason: 'The measured easy pace is within the current pace range.', paceSecondsPerKm: newEasy };
  }
  if (slower !== (decision.kind === 'slower_pace')) {
    return { kind: 'unchanged', reason: 'The measured easy pace is within the current pace range.', paceSecondsPerKm: newEasy };
  }

  if (decision.kind === 'faster_easy' || decision.kind === 'slower_pace') {
    return makePaceOnly(decision.kind === 'slower_pace' ? 'slower_run_pace' : 'completed_easy_run_pace', newEasy);
  }
  if (draft.goalDateFixed) {
    return makePaceOnly('completed_long_run_pace', newEasy);
  }
  const baselineLongSeconds = decision.kind === 'faster_long' ? decision.baselineLongSeconds : NaN;
  if (!Number.isFinite(baselineLongSeconds) || baselineLongSeconds < 60) {
    return makePaceOnly('completed_long_run_pace', newEasy);
  }

  const latestEasy = latestEasyDurationAnchor(snapshot.assignments, currentLogs, resolutions, today);
  const restarted: FitnessAssessmentDraft = { ...draft, planStartDate: cutover };
  const assessment = assessFitness(restarted, `${today}T12:00:00.000Z`);
  const candidate = generateEventDistanceCandidate(restarted, assessment, {
    completedEasyPaceSecondsPerKm: newEasy,
    observedLongestRunMinutes: baselineLongSeconds / 60,
    easyStartMinutes: latestEasy ?? undefined,
    easyBuildProgression: 'eight_percent',
  });
  if (candidate && candidate.kind === 'plan') {
    const newWeekCount = frozenWeekCount + candidate.weeks.length;
    if (newWeekCount < oldWeekCount) {
      return {
        kind: 'proposal',
        adaptation: 'completed_long_run_pace',
        candidate: { goalFamily: candidate.goalFamily, policy: { version: candidate.policy.version }, weeks: candidate.weeks },
        frozen,
        cutover,
        sourceLogIds,
        oldEasyPaceSecondsPerKm: oldEasy,
        newEasyPaceSecondsPerKm: newEasy,
        oldWeekCount,
        newWeekCount,
        inputFingerprint: fingerprint({
          revision: snapshot.revision.id,
          adaptation: 'completed_long_run_pace',
          pace: newEasy,
          logs: sourceLogIds,
          cutover,
          candidate: candidate.weeks.map((week) => week.workouts.map((workout) => [workout.date, workout.slot, workout.target])),
        }),
      };
    }
  }
  return makePaceOnly('completed_long_run_pace', newEasy);
}

function narrowedDistanceGoal(goal: FitnessAssessmentDraft['goal']): DistanceGoalFamily | null {
  return goal === '5k' || goal === '10k' || goal === 'half_marathon' || goal === 'marathon' ? goal : null;
}

function sourceLogIdsAlreadyUsed(explanationJson: string, sourceLogIds: readonly string[]): boolean {
  if (sourceLogIds.length === 0) return false;
  let explanation: unknown;
  try { explanation = JSON.parse(explanationJson); } catch { return false; }
  if (typeof explanation !== 'object' || explanation === null) return false;
  const previous = (explanation as Record<string, unknown>).sourceLogIds;
  if (!Array.isArray(previous)) return false;
  const prevIds = previous.filter((id): id is string => typeof id === 'string');
  if (prevIds.length !== sourceLogIds.length) return false;
  const prevSorted = [...prevIds].sort();
  const nextSorted = [...sourceLogIds].sort();
  return prevSorted.every((id, index) => id === nextSorted[index]);
}

function scaledFutureAssignments(assignments: readonly SessionAssignment[], oldEasy: number, newEasy: number): SessionAssignment[] {
  const ratio = newEasy / oldEasy;
  const changed: SessionAssignment[] = [];
  for (const assignment of assignments) {
    const prescription = decodePrescription(assignment.prescriptionJson);
    if (!prescription) continue;
    let touched = false;
    const steps = prescription.steps.map((step) => {
      const range = step.paceRange;
      if (!range) return step;
      if (range.label !== 'easy' && range.label !== 'steady' && range.label !== 'threshold' && range.label !== 'interval') return step;
      if (!Number.isFinite(range.minSecondsPerKm) || !Number.isFinite(range.maxSecondsPerKm)) return step;
      if (range.minSecondsPerKm <= 0 || range.maxSecondsPerKm < range.minSecondsPerKm) return step;
      touched = true;
      return {
        ...step,
        paceRange: {
          ...range,
          minSecondsPerKm: Math.round(range.minSecondsPerKm * ratio),
          maxSecondsPerKm: Math.round(range.maxSecondsPerKm * ratio),
        },
      };
    });
    if (!touched) continue;
    changed.push({ ...assignment, prescriptionJson: JSON.stringify({ ...prescription, steps }) });
  }
  return changed;
}

function latestEasyDurationAnchor(
  assignments: readonly SessionAssignment[],
  currentLogs: ReadonlyMap<string, ActivityLog>,
  resolutions: readonly SessionResolution[],
  today: DateOnly,
): number | null {
  const latestEasy = latestCompletedLogs(assignments, currentLogs, resolutions, today)
    .filter((item) => item.assignment.role === 'easy' && item.log.durationSeconds !== null)
    .sort((a, b) => b.assignment.plannedDate.localeCompare(a.assignment.plannedDate))[0];
  if (!latestEasy || latestEasy.log.durationSeconds === null) return null;
  return latestEasy.log.durationSeconds / 60;
}

function reportedHarder(log: ActivityLog): boolean {
  return decodeWorkoutFeedback(log.reportedEffort)?.comparison === 'harder';
}

function proposeOpeningLongRunCorrection(snapshot: PlanSnapshot, draft: FitnessAssessmentDraft, resolutions: readonly SessionResolution[], today: DateOnly): ActiveDistancePaceProposal | null {
  if (resolutions.length) return null;
  const issue = openingLongRunIssue(snapshot, draft, today);
  if (!issue) return null;
  const { comfortable, longest, currentMinutes } = issue;
  const oldEasy = currentEasyPace(snapshot.assignments, today);
  const assessment = assessFitness(draft, `${today}T12:00:00.000Z`);
  const candidate = generateEventDistanceCandidate(draft, assessment, { easyBuildProgression: 'eight_percent' });
  if (!candidate || candidate.kind === 'blocked') return { kind: 'blocked', reasonCodes: candidate?.reasonCodes ?? ['unsupported_goal'], paceSecondsPerKm: null };
  const firstNewLong = candidate.weeks[0]?.workouts.find((item) => item.role === 'long');
  if (!firstNewLong || firstNewLong.target.kind !== 'duration_seconds' || firstNewLong.target.value / 60 >= currentMinutes) return null;
  const newRange = candidate.weeks[0]?.workouts.find((item) => item.role === 'easy')?.steps.find((item) => item.paceRange?.label === 'easy')?.paceRange;
  const newEasy = newRange ? (newRange.minSecondsPerKm + newRange.maxSecondsPerKm) / 2 : oldEasy ?? 480;
  return {
    kind: 'proposal',
    adaptation: 'comfort_baseline',
    candidate,
    frozen: [],
    cutover: nextMondayOnOrAfter(draft.planStartDate as DateOnly) as DateOnly,
    sourceLogIds: [],
    oldEasyPaceSecondsPerKm: oldEasy,
    newEasyPaceSecondsPerKm: newEasy,
    oldWeekCount: Math.max(0, ...snapshot.assignments.map((item) => decodePrescription(item.prescriptionJson)?.week ?? 0)),
    newWeekCount: candidate.weeks.length,
    inputFingerprint: fingerprint({
      revision: snapshot.revision.id,
      comfortable,
      longest,
      currentMinutes,
      candidate: candidate.weeks.map((week) => week.workouts.map((workout) => [workout.date, workout.slot, workout.target])),
    }),
  };
}

export function openingLongRunIssue(snapshot: PlanSnapshot, draft: FitnessAssessmentDraft, today: DateOnly): { comfortable: number; longest: number; currentMinutes: number; suggestedMinutes: number } | null {
  if (snapshot.plan.mode !== 'real' || !snapshot.revision.engineVersion.startsWith('dynamic-distance-')) return null;
  if (snapshot.assignments.some((item) => item.plannedDate <= today)) return null;
  if (draft.currentTrainingStatus !== 'currently_training' && !(draft.currentTrainingStatus === 'returning_after_break' && draft.currentCapabilityConfirmedAt)) return null;
  const comfortable = Number(draft.comfortableRunMinutes);
  const longest = Number(draft.longestSessionMinutes);
  if (!Number.isFinite(comfortable) || comfortable <= 0 || !Number.isFinite(longest) || longest <= 0) return null;
  const firstLong = [...snapshot.assignments].filter((item) => item.role === 'long').sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))[0];
  const currentMinutes = durationMinutes(firstLong);
  const suggestedMinutes = firstLongRunFromCapacity(comfortable, longest);
  return currentMinutes !== null && currentMinutes > suggestedMinutes ? { comfortable, longest, currentMinutes, suggestedMinutes } : null;
}

function currentEasyPace(assignments: readonly SessionAssignment[], today: DateOnly): number | null {
  const easy = [...assignments].filter((item) => item.role === 'easy').sort((a, b) => a.plannedDate.localeCompare(b.plannedDate));
  const selected = easy.find((item) => item.plannedDate >= today) ?? easy.at(-1);
  const range = selected && decodePrescription(selected.prescriptionJson)?.steps.find((step) => step.paceRange?.label === 'easy')?.paceRange;
  return range ? (range.minSecondsPerKm + range.maxSecondsPerKm) / 2 : null;
}

function durationMinutes(assignment: SessionAssignment | undefined): number | null {
  if (!assignment) return null;
  const seconds = decodePrescription(assignment.prescriptionJson)?.target.durationSeconds;
  return seconds && seconds > 0 ? seconds / 60 : null;
}

function latestCompletedLogs(assignments: readonly SessionAssignment[], currentLogs: ReadonlyMap<string, ActivityLog>, resolutions: readonly SessionResolution[], today: DateOnly): { assignment: SessionAssignment; log: ActivityLog }[] {
  const latestResolutions = new Map<string, SessionResolution>();
  for (const item of [...resolutions].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))) {
    if (!latestResolutions.has(item.sessionId)) latestResolutions.set(item.sessionId, item);
  }
  const result: { assignment: SessionAssignment; log: ActivityLog }[] = [];
  for (const assignment of assignments) {
    if (latestResolutions.get(assignment.logicalSessionId)?.kind !== 'completed') continue;
    const log = currentLogs.get(assignment.logicalSessionId);
    if (!log || log.actualDate > today || !Number.isFinite(log.durationSeconds) || (log.durationSeconds ?? 0) < 60 || reportedHarder(log)) continue;
    if (meetsPrescriptionTarget(decodePrescription(assignment.prescriptionJson)?.target, log)) result.push({ assignment, log });
  }
  return result;
}
