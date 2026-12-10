import { isDateOnly, type DateOnly } from '@/domain/calendar/dateOnly';
import { addCalendarDays } from '@/domain/calendar/operations';
import {
  RELIABLE_EASY_RUN_MAX_AGE_DAYS, RELIABLE_PACE_MAX_SECONDS_PER_KM,
  RELIABLE_PACE_MIN_SECONDS_PER_KM, RELIABLE_PACE_TOLERANCE_RATIO,
} from '@/domain/coaching/reliableRunPace';
import type { ActivityLog, SessionAssignment, SessionResolution } from '@/domain/training/entities';
import { decodeWorkoutFeedback } from '@/domain/training/feedback';
import { decodePrescription } from '@/domain/training/prescription';
import { completedPlannedDistance, meetsPrescriptionTarget, prescribedEasyPace } from '@/domain/training/trackedOutcome';

export type SessionAdaptationEvidence =
  | { kind: 'none'; reason: string; harder?: true }
  | { kind: 'faster_long'; secondsPerKm: number; baselineLongSeconds: number; sourceLogIds: string[] }
  | { kind: 'faster_easy'; secondsPerKm: number; sourceLogIds: string[] }
  | { kind: 'slower_pace'; secondsPerKm: number; sourceLogIds: string[] }
  | { kind: 'comfortable_distance'; meters: number; sourceLogIds: string[] };

interface SessionAdaptationInput {
  assignments: readonly SessionAssignment[];
  currentLogs: ReadonlyMap<string, ActivityLog>;
  resolutions: readonly SessionResolution[];
  today: DateOnly;
}

function clearConcerns(log: ActivityLog): boolean {
  try {
    const value: unknown = JSON.parse(log.concernFlagsJson);
    return Array.isArray(value) && value.length === 0;
  } catch {
    return false;
  }
}

function workoutEvidence(assignment: SessionAssignment, resolution: SessionResolution | undefined, input: SessionAdaptationInput) {
  if (!resolution || (resolution.kind !== 'completed' && resolution.kind !== 'partial')) return null;
  const log = input.currentLogs.get(assignment.logicalSessionId);
  const prescription = decodePrescription(assignment.prescriptionJson);
  if (!log || !prescription || !clearConcerns(log) || !isDateOnly(log.actualDate)
    || log.actualDate > input.today || log.actualDate < addCalendarDays(input.today, -RELIABLE_EASY_RUN_MAX_AGE_DAYS)) return null;

  const feedback = decodeWorkoutFeedback(log.reportedEffort);
  const expected = prescribedEasyPace(prescription);
  const metTarget = meetsPrescriptionTarget(prescription.target, log)
    || (assignment.role === 'long' && completedPlannedDistance(prescription, log));
  const completed = resolution.kind === 'completed' && metTarget;
  const duration = log.durationSeconds ?? 0;
  const distance = log.distanceMeters ?? 0;
  const pace = duration > 0 && distance > 0 ? duration * 1000 / distance : NaN;
  const prescribedRunWalk = /run[ /-]+walk/i.test(prescription.purpose);
  const secondsPerKm = completed && feedback?.continuousGps === true && log.source === 'gps' && !prescribedRunWalk
    && Number.isFinite(pace) && pace >= RELIABLE_PACE_MIN_SECONDS_PER_KM && pace <= RELIABLE_PACE_MAX_SECONDS_PER_KM ? pace : null;
  return { log, feedback, completed, metTarget, expected, secondsPerKm };
}

export function selectSessionAdaptation(input: SessionAdaptationInput): SessionAdaptationEvidence {
  const resolutions = new Map<string, SessionResolution>();
  for (const item of [...input.resolutions].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))) {
    if (!resolutions.has(item.sessionId)) resolutions.set(item.sessionId, item);
  }
  const latest = resolutions.values().next().value;
  const assignment = latest && input.assignments.find((item) => item.logicalSessionId === latest.sessionId);
  if (!assignment || (assignment.role !== 'easy' && assignment.role !== 'long')) {
    return { kind: 'none', reason: 'A recorded easy or long run is needed for a pace update.' };
  }
  const current = workoutEvidence(assignment, latest, input);
  if (!current) return { kind: 'none', reason: 'A skipped or unverified run does not update pace.' };

  if (current.feedback?.comparison === 'harder') {
    const meters = current.feedback.comfortableDistanceMeters;
    if (!current.metTarget && meters !== undefined && (current.log.distanceMeters === null || meters <= current.log.distanceMeters)) {
      return { kind: 'comfortable_distance', meters, sourceLogIds: [current.log.id] };
    }
    if (current.secondsPerKm !== null && current.secondsPerKm >= current.expected * 1.03) {
      return { kind: 'slower_pace', secondsPerKm: current.secondsPerKm, sourceLogIds: [current.log.id] };
    }
    return { kind: 'none', harder: true, reason: 'Your last workout felt harder than expected. It did not provide enough evidence for a pace update.' };
  }

  const longRun = assignment.role === 'long';
  const waitForPair: SessionAdaptationEvidence = {
    kind: 'none',
    reason: longRun
      ? 'Two consecutive uninterrupted long runs at a faster pace, marked Easier or As expected, are needed to shorten the plan.'
      : 'Two consistent uninterrupted easy runs at a faster pace are needed to update pace.',
  };
  const currentPace = current.secondsPerKm;
  if (currentPace === null || currentPace >= current.expected
    || (longRun && current.feedback?.comparison !== 'easier' && current.feedback?.comparison !== 'expected')) return waitForPair;

  const sameRole = input.assignments.filter((item) => item.role === assignment.role)
    .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate) || a.id.localeCompare(b.id));
  const index = sameRole.findIndex((item) => item.id === assignment.id);
  const previous = longRun ? sameRole.slice(Math.max(0, index - 1), index) : sameRole.slice(0, index).reverse();
  for (const item of previous) {
    const prior = workoutEvidence(item, resolutions.get(item.logicalSessionId), input);
    if (!prior || prior.secondsPerKm === null || prior.secondsPerKm >= prior.expected
      || prior.log.actualDate > current.log.actualDate || prior.feedback?.comparison === 'harder'
      || (longRun && prior.feedback?.comparison !== 'easier' && prior.feedback?.comparison !== 'expected')) continue;
    const slower = Math.max(prior.secondsPerKm, currentPace);
    if (Math.abs(prior.secondsPerKm - currentPace) > slower * RELIABLE_PACE_TOLERANCE_RATIO) continue;
    const secondsPerKm = (prior.secondsPerKm + currentPace) / 2;
    const sourceLogIds = [prior.log.id, current.log.id];
    return longRun
      ? { kind: 'faster_long', secondsPerKm, sourceLogIds, baselineLongSeconds: current.log.durationSeconds! }
      : { kind: 'faster_easy', secondsPerKm, sourceLogIds };
  }
  return waitForPair;
}
