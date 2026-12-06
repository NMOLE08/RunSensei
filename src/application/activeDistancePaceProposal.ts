import { addCalendarDays } from '@/domain/calendar/operations';
import { nextMondayOnOrAfter } from '@/domain/planning/runnerConstraints';
import { assessFitness } from '@/domain/assessment/assessFitness';
import type { FitnessAssessmentDraft } from '@/domain/assessment/types';
import type { ActivityLog, PlanSnapshot, SessionAssignment, SessionResolution } from '@/domain/training/entities';
import { decodePrescription } from '@/domain/training/prescription';
import { fingerprint } from '@/domain/context';
import { selectReliableRunPace } from '@/domain/coaching/reliableRunPace';
import { firstLongRunFromCapacity } from '@/domain/coaching/distanceLongRunProjection';
import { generateEventDistanceCandidate } from './eventDistanceCandidate';

type DateOnly = `${number}-${number}-${number}`;
type Proposal = Extract<ReturnType<typeof generateEventDistanceCandidate>, { kind: 'plan' }>;

export type ActiveDistancePaceProposal =
  | { kind: 'no_evidence'; reason: string }
  | { kind: 'unchanged'; reason: string; paceSecondsPerKm: number }
  | { kind: 'blocked'; reasonCodes: readonly string[]; paceSecondsPerKm: number | null }
  | { kind: 'proposal'; adaptation: 'completed_easy_run_pace' | 'comfort_baseline'; candidate: Proposal; frozen: readonly SessionAssignment[]; cutover: DateOnly; sourceLogIds: readonly string[]; oldEasyPaceSecondsPerKm: number | null; newEasyPaceSecondsPerKm: number; oldWeekCount: number; newWeekCount: number; inputFingerprint: string };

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
  const latestOutcome = [...resolutions].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))[0];
  if (latestOutcome && latestOutcome.kind !== 'completed') {
    return { kind: 'no_evidence', reason: 'A skipped or partial workout does not trigger a pace revision.' };
  }
  const measured = selectReliableRunPace(logs, resolutions, today);
  if (!measured) return { kind: 'no_evidence', reason: 'Two consistent completed GPS easy runs are needed before pace can change.' };
  const oldEasy = currentEasyPace(snapshot.assignments, today);
  if (oldEasy !== null && Math.abs(measured.secondsPerKm - oldEasy) / oldEasy < 0.03) {
    return { kind: 'unchanged', reason: 'The measured easy pace is within the current pace range.', paceSecondsPerKm: measured.secondsPerKm };
  }
  const resolvedIds = new Set(resolutions.map((item) => item.sessionId));
  const lastRecordedDate = snapshot.assignments.filter((item) => resolvedIds.has(item.logicalSessionId)).map((item) => item.plannedDate).sort().at(-1);
  const freezeThrough = lastRecordedDate && lastRecordedDate > today ? lastRecordedDate : today;
  const cutover = nextMondayOnOrAfter(addCalendarDays(freezeThrough, 1)) as DateOnly;
  const frozen = snapshot.assignments.filter((item) => item.plannedDate < cutover);
  const completed = latestCompletedLogs(snapshot.assignments, logs, resolutions);
  const longest = completed.filter((item) => item.assignment.role === 'long' && item.log.durationSeconds !== null).sort((a, b) => b.assignment.plannedDate.localeCompare(a.assignment.plannedDate))[0];
  const latestEasy = completed.filter((item) => item.assignment.role === 'easy' && item.log.durationSeconds !== null).sort((a, b) => b.assignment.plannedDate.localeCompare(a.assignment.plannedDate))[0];
  const firstLong = snapshot.assignments.find((item) => item.role === 'long');
  const firstEasy = snapshot.assignments.find((item) => item.role === 'easy');
  const baselineLongMinutes = longest?.log.durationSeconds !== null && longest?.log.durationSeconds !== undefined
    ? longest.log.durationSeconds / 60 : durationMinutes(firstLong);
  const baselineEasyMinutes = latestEasy?.log.durationSeconds !== null && latestEasy?.log.durationSeconds !== undefined
    ? latestEasy.log.durationSeconds / 60 : durationMinutes(firstEasy) ?? 15;
  const restarted = { ...draft, planStartDate: cutover };
  const assessment = assessFitness(restarted, `${today}T12:00:00.000Z`);
  const candidate = generateEventDistanceCandidate(restarted, assessment, {
    completedEasyPaceSecondsPerKm: measured.secondsPerKm,
    observedLongestRunMinutes: baselineLongMinutes ?? undefined,
    easyStartMinutes: baselineEasyMinutes,
    easyBuildProgression: 'eight_percent',
  });
  if (!candidate || candidate.kind === 'blocked') return { kind: 'blocked', reasonCodes: candidate?.reasonCodes ?? ['unsupported_goal'], paceSecondsPerKm: measured.secondsPerKm };
  const oldWeekCount = Math.max(...snapshot.assignments.map((item) => decodePrescription(item.prescriptionJson)?.week ?? 0));
  const completedWeeks = new Set(frozen.map((item) => decodePrescription(item.prescriptionJson)?.week).filter((value) => value !== undefined)).size;
  return {
    kind: 'proposal', adaptation: 'completed_easy_run_pace', candidate, frozen, cutover, sourceLogIds: measured.sourceLogIds,
    oldEasyPaceSecondsPerKm: oldEasy, newEasyPaceSecondsPerKm: measured.secondsPerKm,
    oldWeekCount, newWeekCount: completedWeeks + candidate.weeks.length,
    inputFingerprint: fingerprint({ revision: snapshot.revision.id, logs: measured.sourceLogIds, cutover, candidate: candidate.weeks.map((week) => week.workouts.map((workout) => [workout.date, workout.slot, workout.target])) }),
  };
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
  return { kind: 'proposal', adaptation: 'comfort_baseline', candidate, frozen: [],
    cutover: nextMondayOnOrAfter(draft.planStartDate as DateOnly) as DateOnly, sourceLogIds: [],
    oldEasyPaceSecondsPerKm: oldEasy, newEasyPaceSecondsPerKm: newEasy,
    oldWeekCount: Math.max(...snapshot.assignments.map((item) => decodePrescription(item.prescriptionJson)?.week ?? 0)),
    newWeekCount: candidate.weeks.length,
    inputFingerprint: fingerprint({ revision: snapshot.revision.id, comfortable, longest, currentMinutes,
      candidate: candidate.weeks.map((week) => week.workouts.map((workout) => [workout.date, workout.slot, workout.target])) }),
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

function latestCompletedLogs(assignments: readonly SessionAssignment[], logs: readonly ActivityLog[], resolutions: readonly SessionResolution[]) {
  const byId = new Map(assignments.map((item) => [item.logicalSessionId, item]));
  const result: { assignment: SessionAssignment; log: ActivityLog }[] = [];
  for (const assignment of assignments) {
    const latestResolution = resolutions.filter((item) => item.sessionId === assignment.logicalSessionId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (latestResolution?.kind !== 'completed') continue;
    const superseded = new Set(logs.filter((item) => item.previousVersionId).map((item) => item.previousVersionId));
    const log = logs.filter((item) => item.sessionId === assignment.logicalSessionId && !superseded.has(item.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (log && byId.has(assignment.logicalSessionId)) result.push({ assignment, log });
  }
  return result;
}
