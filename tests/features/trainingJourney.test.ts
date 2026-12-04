import type { DateOnly } from '@/domain/calendar/dateOnly';
import type { SessionAssignment } from '@/domain/training/entities';
import {
  nextScheduledAssignment,
  nextScheduledAssignments,
  publishedWeekStops,
  weekStartForDate,
  weekStopForDate,
} from '@/features/execution/trainingJourney';

const assignment = (id: string, plannedDate: DateOnly): SessionAssignment => ({
  id,
  logicalSessionId: `logical-${id}`,
  revisionId: 'revision-1',
  plannedDate,
  phase: 'base',
  role: 'easy',
  prescriptionJson: '{}',
});

describe('training journey model', () => {
  it('derives one Monday-to-Sunday stop for a one-week plan and looks up the selected or current week', () => {
    const monday = assignment('mon', '2026-11-02');
    const wednesday = assignment('wed', '2026-11-04');
    const friday = assignment('fri', '2026-11-06');
    const assignments = [friday, monday, wednesday];

    expect(weekStartForDate('2026-11-08')).toBe('2026-11-02');
    const stops = publishedWeekStops(assignments);
    expect(stops).toEqual([{
      weekStart: '2026-11-02',
      weekEnd: '2026-11-08',
      assignments: [monday, wednesday, friday],
    }]);
    expect(weekStopForDate(stops, '2026-11-04')).toEqual(stops[0]);
    expect(weekStopForDate(stops, '2026-11-05')?.weekStart).toBe('2026-11-02');
    expect(weekStopForDate(stops, '2026-11-09')).toBeNull();
    expect(nextScheduledAssignment(assignments, '2026-11-03')).toMatchObject({ id: 'wed', plannedDate: '2026-11-04' });
    expect(nextScheduledAssignment(assignments, '2026-11-07')).toBeNull();
  });

  it('keeps sparse weeks sparse instead of filling unpublished calendar weeks', () => {
    const assignments = [
      assignment('later', '2026-11-18'),
      assignment('first', '2026-11-04'),
    ];

    const stops = publishedWeekStops(assignments);
    expect(stops.map((stop) => stop.weekStart)).toEqual(['2026-11-02', '2026-11-16']);
    expect(stops.map((stop) => stop.weekEnd)).toEqual(['2026-11-08', '2026-11-22']);
    expect(weekStopForDate(stops, '2026-11-10')).toBeNull();
    expect(nextScheduledAssignment(assignments, '2026-11-05')).toMatchObject({ id: 'later', plannedDate: '2026-11-18' });
  });

  it('uses the next real assignment on a recovery day without creating a workout for the selected date', () => {
    const assignments = [
      assignment('mon', '2026-11-02'),
      assignment('fri', '2026-11-06'),
      assignment('next-mon', '2026-11-09'),
    ];
    const stops = publishedWeekStops(assignments);

    expect(weekStopForDate(stops, '2026-11-04')?.weekStart).toBe('2026-11-02');
    expect(nextScheduledAssignment(assignments, '2026-11-04')).toMatchObject({ id: 'fri', plannedDate: '2026-11-06' });
    expect(nextScheduledAssignment(assignments, '2026-11-08')).toMatchObject({ id: 'next-mon', plannedDate: '2026-11-09' });
  });

  it('keeps multiple assignments on the same date as separate scheduled entries', () => {
    const assignments = [
      assignment('second', '2026-11-04'),
      assignment('first', '2026-11-04'),
      assignment('later', '2026-11-06'),
    ];
    const stops = publishedWeekStops(assignments);

    expect(stops).toHaveLength(1);
    expect(stops[0]?.assignments.map((item) => item.id)).toEqual(['first', 'second', 'later']);
    expect(nextScheduledAssignments(assignments, '2026-11-02').map((item) => item.id)).toEqual(['first', 'second']);
    expect(nextScheduledAssignment(assignments, '2026-11-02')).toMatchObject({ id: 'first', plannedDate: '2026-11-04' });
    expect(nextScheduledAssignment(assignments, '2026-11-05')).toMatchObject({ id: 'later', plannedDate: '2026-11-06' });
  });
});
