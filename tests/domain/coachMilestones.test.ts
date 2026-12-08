import { authoredRecoveryDay, completedWeekMilestone, first5kMilestone } from '@/domain/coachMilestones';
import type { TrackerHistoryItem } from '@/application/trackerHistory';
import type { PlanSnapshot, SessionResolution } from '@/domain/training/entities';
const run = (id: string, startedAtMs: number, distanceMeters: number | null, mode: 'run' | 'walk' = 'run') => ({ id, startedAtMs, distanceMeters, mode, gps: true }) as TrackerHistoryItem;
const prescriptionJson = JSON.stringify({ week: 1, target: { durationSeconds: 1800 }, purpose: 'Training', effortCue: 'Easy', steps: [], approvedAlternatives: [] });
const snapshot = { plan: { id: 'plan', mode: 'real', recommendationState: 'active', activeRevisionId: 'revision' }, revision: { id: 'revision' }, assignments: [{ id: 'a', logicalSessionId: 'logical-a', revisionId: 'revision', plannedDate: '2026-12-07', role: 'easy', prescriptionJson }, { id: 'b', logicalSessionId: 'logical-b', revisionId: 'revision', plannedDate: '2026-12-09', role: 'long', prescriptionJson }] } as PlanSnapshot;
const resolution = (sessionId: string, kind: SessionResolution['kind'], createdAt = '2026-12-09') => ({ id: `${sessionId}:${createdAt}`, sessionId, kind, revisionId: 'revision', createdAt }) as SessionResolution;
it('awards only the earliest qualifying saved GPS run including archived history', () => {
  const history = [run('new', 30, 6000), run('old-cloud', 10, 5000), run('walk', 1, 7000, 'walk')];
  expect(first5kMilestone('new', history)).toBeNull();
  expect(first5kMilestone('old-cloud', history)).toBe('first-5k:old-cloud');
  expect(first5kMilestone('old-cloud', [...history, run('unknown', 0, null)])).toBeNull();
  expect(first5kMilestone('short', [run('short', 0, 4999)])).toBeNull();
});
it('requires every assignment completed and respects a later correction', () => {
  const complete = [resolution('logical-a', 'completed'), resolution('logical-b', 'completed')];
  expect(completedWeekMilestone(snapshot, complete, 1)).toBe('week:plan:1');
  for (const kind of ['partial', 'skipped', 'different_activity'] as const) expect(completedWeekMilestone(snapshot, [complete[0], resolution('logical-b', kind)], 1)).toBeNull();
  expect(completedWeekMilestone(snapshot, complete.slice(0, 1), 1)).toBeNull();
  expect(completedWeekMilestone(snapshot, [...complete, resolution('logical-b', 'skipped', '2026-12-10')], 1)).toBeNull();
  expect(completedWeekMilestone(snapshot, complete, 2)).toBeNull();
  expect(completedWeekMilestone({ ...snapshot, plan: { ...snapshot.plan, recommendationState: 'needs_review' } }, complete, 1)).toBeNull();
  expect(completedWeekMilestone({ ...snapshot, plan: { ...snapshot.plan, mode: 'demo' } }, complete, 1)).toBeNull();
  expect(completedWeekMilestone({ ...snapshot, assignments: [...snapshot.assignments, { ...snapshot.assignments[0], id: 'bad', prescriptionJson: '{}' }] }, complete, 1)).toBeNull();
});
it('allows only off-days inside a published active week, not missing activity records', () => {
  expect(authoredRecoveryDay(snapshot, '2026-12-08')).toBe(true);
  expect(authoredRecoveryDay(snapshot, '2026-12-06')).toBe(false);
  expect(authoredRecoveryDay(snapshot, '2026-12-14')).toBe(false);
  expect(authoredRecoveryDay({ ...snapshot, assignments: [] }, '2026-12-08')).toBe(false);
  expect(authoredRecoveryDay({ ...snapshot, plan: { ...snapshot.plan, mode: 'demo' } }, '2026-12-08')).toBe(false);
  expect(authoredRecoveryDay({ ...snapshot, assignments: [{ ...snapshot.assignments[0], plannedDate: '2026-12-09' }] }, '2026-12-08')).toBe(false);
  expect(authoredRecoveryDay(snapshot, '2026-12-07')).toBe(false);
  const rest = { ...snapshot, assignments: [{ ...snapshot.assignments[0], role: 'rest' }] };
  expect(authoredRecoveryDay(rest, '2026-12-07')).toBe(true);
  expect(authoredRecoveryDay({ ...rest, plan: { ...rest.plan, recommendationState: 'health_hold' } }, '2026-12-07')).toBe(false);
});
