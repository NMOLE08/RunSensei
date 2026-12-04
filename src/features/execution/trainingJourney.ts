import type { DateOnly } from '@/domain/calendar/dateOnly';
import { addCalendarDays, weekday } from '@/domain/calendar/operations';
import type { SessionAssignment } from '@/domain/training/entities';

export interface PublishedWeekStop {
  weekStart: DateOnly;
  weekEnd: DateOnly;
  assignments: SessionAssignment[];
}

/** The Monday that starts the calendar week containing a date. */
export function weekStartForDate(date: DateOnly): DateOnly {
  return addCalendarDays(date, -weekday(date));
}

/**
 * Published weeks are the distinct Monday starts present in saved assignments.
 * Missing weeks stay missing rather than being filled in with an invented stop.
 */
export function publishedWeekStops(assignments: readonly SessionAssignment[]): PublishedWeekStop[] {
  const assignmentsByWeek = new Map<DateOnly, SessionAssignment[]>();
  for (const assignment of assignments) {
    const weekStart = weekStartForDate(assignment.plannedDate);
    const weekAssignments = assignmentsByWeek.get(weekStart);
    if (weekAssignments) weekAssignments.push(assignment);
    else assignmentsByWeek.set(weekStart, [assignment]);
  }
  return [...assignmentsByWeek.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([weekStart, weekAssignments]) => ({
      weekStart,
      weekEnd: addCalendarDays(weekStart, 6),
      assignments: [...weekAssignments].sort(compareAssignments),
    }));
}

/**
 * Looks up the published stop for a selected or current date. A date in an
 * unpublished week returns null instead of snapping to the nearest stop.
 */
export function weekStopForDate(stops: readonly PublishedWeekStop[], date: DateOnly): PublishedWeekStop | null {
  const weekStart = weekStartForDate(date);
  return stops.find((stop) => stop.weekStart === weekStart) ?? null;
}

/** The first scheduled assignment on or after the selected date. */
export function nextScheduledAssignment(assignments: readonly SessionAssignment[], selectedDate: DateOnly): SessionAssignment | null {
  return nextScheduledAssignments(assignments, selectedDate)[0] ?? null;
}

/**
 * All assignments on the next scheduled date, kept as separate entries when
 * more than one workout is saved for the same day.
 */
export function nextScheduledAssignments(assignments: readonly SessionAssignment[], selectedDate: DateOnly): SessionAssignment[] {
  const ordered = [...assignments]
    .filter((assignment) => assignment.plannedDate >= selectedDate)
    .sort(compareAssignments);
  const nextDate = ordered[0]?.plannedDate;
  return nextDate ? ordered.filter((assignment) => assignment.plannedDate === nextDate) : [];
}

function compareAssignments(left: SessionAssignment, right: SessionAssignment): number {
  return left.plannedDate.localeCompare(right.plannedDate) || left.id.localeCompare(right.id);
}
