import { addCalendarDays, weekday } from '@/domain/calendar/operations';
import { isDateOnly } from '@/domain/calendar/dateOnly';
import type { TrackerHistoryItem } from '@/application/trackerHistory';
import type { PlanSnapshot, SessionResolution } from '@/domain/training/entities';
import { decodePrescription } from '@/domain/training/prescription';

/** Complete, owned saved history is required; callers suppress on a failed archive read. */
export function first5kMilestone(activityId: string, history: readonly TrackerHistoryItem[]): string | null {
  if (history.some(item => !Number.isFinite(item.startedAtMs) || (item.mode === 'run' && (item.distanceMeters === null || !Number.isFinite(item.distanceMeters))))) return null;
  const first = history.filter(item => item.mode === 'run' && item.gps && item.distanceMeters! >= 5000)
    .sort((a, b) => a.startedAtMs - b.startedAtMs || a.id.localeCompare(b.id))[0];
  return first?.id === activityId ? `first-5k:${first.id}` : null;
}

export function completedWeekMilestone(snapshot: PlanSnapshot, resolutions: readonly SessionResolution[], week: number): string | null {
  if (snapshot.plan.mode !== 'real' || snapshot.plan.recommendationState !== 'active' || snapshot.plan.activeRevisionId !== snapshot.revision.id) return null;
  const decoded = snapshot.assignments.map(assignment => ({ assignment, prescription: decodePrescription(assignment.prescriptionJson) }));
  if (decoded.some(item => !item.prescription)) return null;
  const required = decoded.filter(item => item.prescription!.week === week && !isRestRole(item.assignment.role));
  if (!required.length) return null;
  const complete = required.every(({ assignment }) => {
    const latest = resolutions.filter(item => item.sessionId === assignment.logicalSessionId && item.revisionId === snapshot.revision.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))[0];
    return latest?.kind === 'completed';
  });
  return complete ? `week:${snapshot.plan.id}:${week}` : null;
}

function isRestRole(role: string): boolean { return ['rest', 'recovery', 'rest_day', 'recovery_day'].includes(role); }

/** An off-day inside a persisted published week; never inferred from activity history. */
export function authoredRecoveryDay(snapshot: PlanSnapshot, date: string): boolean {
  if (!isDateOnly(date) || snapshot.plan.mode !== 'real' || snapshot.plan.recommendationState !== 'active' || snapshot.plan.activeRevisionId !== snapshot.revision.id) return false;
  const assignments = snapshot.assignments;
  if (!assignments.length || assignments.some(item => !decodePrescription(item.prescriptionJson))) return false;
  const firstDate = assignments.map(item => item.plannedDate).sort()[0];
  if (date < firstDate) return false;
  const day = assignments.filter(item => item.plannedDate === date);
  if (day.length) return day.every(item => isRestRole(item.role));
  const weekStart = addCalendarDays(date, -weekday(date));
  const weekEnd = addCalendarDays(weekStart, 6);
  return assignments.some(item => item.plannedDate >= weekStart && item.plannedDate <= weekEnd);
}
