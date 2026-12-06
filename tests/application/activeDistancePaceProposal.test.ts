import { proposeActiveDistancePace } from '@/application/activeDistancePaceProposal';
import { buildActiveDistancePaceRevision } from '@/application/buildActiveDistancePaceRevision';
import { emptyFitnessAssessmentDraft } from '@/domain/assessment/types';
import type { ActivityLog, PlanSnapshot, SessionResolution } from '@/domain/training/entities';

const draft = { ...emptyFitnessAssessmentDraft('runner', 'Asia/Calcutta'), goal: '5k' as const, trainingObjective: 'finish' as const,
  currentTrainingStatus: 'currently_training' as const, interruption: 'none' as const, trainingDays: [1, 6], planStartDate: '2027-01-04' };
const prescription = (week: number, minutes: number) => JSON.stringify({ week, target: { durationSeconds: minutes * 60 }, purpose: 'Easy running', effortCue: 'easy',
  steps: [{ label: 'work', instruction: 'Easy running', durationSeconds: minutes * 60, paceRange: { label: 'easy', minSecondsPerKm: 466, maxSecondsPerKm: 494 } }], approvedAlternatives: [] });
const snapshot: PlanSnapshot = {
  plan: { id: 'plan', goalId: 'goal', templateId: 'dynamic', mode: 'real', activeRevisionId: 'rev1', recommendationState: 'needs_review', validationFingerprint: 'old', createdAt: '2027-01-01T00:00:00Z' },
  revision: { id: 'rev1', planId: 'plan', parentRevisionId: null, engineVersion: 'dynamic-distance-v4.1', templateVersion: '4.1.0-draft', ruleVersion: '4.1.0-draft', inputFingerprint: 'old', explanationJson: '{}', createdAt: '2027-01-01T00:00:00Z' },
  assignments: [
    { id: 'a1', logicalSessionId: 'easy1', revisionId: 'rev1', plannedDate: '2027-01-05', phase: 'training', role: 'easy', prescriptionJson: prescription(1, 20) },
    { id: 'a2', logicalSessionId: 'long1', revisionId: 'rev1', plannedDate: '2027-01-09', phase: 'training', role: 'long', prescriptionJson: prescription(1, 30) },
    { id: 'a3', logicalSessionId: 'easy2', revisionId: 'rev1', plannedDate: '2027-01-12', phase: 'training', role: 'easy', prescriptionJson: prescription(2, 22) },
    { id: 'a4', logicalSessionId: 'long2', revisionId: 'rev1', plannedDate: '2027-01-16', phase: 'training', role: 'long', prescriptionJson: prescription(2, 32) },
    { id: 'a5', logicalSessionId: 'easy3', revisionId: 'rev1', plannedDate: '2027-01-26', phase: 'training', role: 'easy', prescriptionJson: prescription(3, 24) },
  ],
};
const log = (id: string, sessionId: string, date: `${number}-${number}-${number}`): ActivityLog => ({ id, previousVersionId: null, sessionId, actualDate: date,
  durationSeconds: 1260, distanceMeters: 3000, intendedEffort: 'easy', reportedEffort: null, source: 'gps', reasonsJson: '[]', concernFlagsJson: '[]', createdAt: `${date}T12:00:00Z` });
const resolution = (id: string, sessionId: string, date: string): SessionResolution => ({ id, sessionId, revisionId: 'rev1', kind: 'completed', reason: null, eventId: id, createdAt: `${date}T12:01:00Z` });

describe('active distance pace proposal', () => {
  it('proposes a future-only correction for an unopened 200-minute first long run', () => {
    const opening = { ...snapshot, assignments: snapshot.assignments.map((item) => item.id === 'a2'
      ? { ...item, prescriptionJson: prescription(1, 200) } : item) };
    const profile = { ...draft, goal: 'half_marathon' as const, comfortableRunMinutes: '60', longestSessionMinutes: '200',
      longestSessionDate: '2026-12-20', weeklyMinutes: '120', weeklyDistance: '15' };
    const result = proposeActiveDistancePace({ snapshot: opening, draft: profile, logs: [], resolutions: [], today: '2027-01-01' });
    expect(result.kind).toBe('proposal');
    if (result.kind !== 'proposal') return;
    expect(result.adaptation).toBe('comfort_baseline');
    expect(result.frozen).toEqual([]);
    expect(result.candidate.weeks[0].workouts.find((workout) => workout.role === 'long')?.target).toEqual({ kind: 'duration_seconds', value: 75 * 60 });
    expect(result.newWeekCount).toBeGreaterThan(result.oldWeekCount);
  });
  it('waits for two measured completed easy runs', () => {
    expect(proposeActiveDistancePace({ snapshot, draft, logs: [log('l1', 'easy1', '2027-01-05')], resolutions: [resolution('r1', 'easy1', '2027-01-05')], today: '2027-01-20' }).kind).toBe('no_evidence');
  });

  it('uses measured pace to propose a new future calendar without changing completed weeks', () => {
    const result = proposeActiveDistancePace({ snapshot, draft,
      logs: [log('l1', 'easy1', '2027-01-05'), log('l2', 'easy2', '2027-01-12')],
      resolutions: [resolution('r1', 'easy1', '2027-01-05'), resolution('r2', 'easy2', '2027-01-12')], today: '2027-01-20' });
    expect(result.kind).toBe('proposal');
    if (result.kind !== 'proposal') return;
    expect(result.sourceLogIds).toEqual(['l1', 'l2']);
    expect(result.newEasyPaceSecondsPerKm).toBe(420);
    expect(result.cutover).toBe('2027-01-25');
    expect(result.frozen.map((item) => item.id)).toEqual(['a1', 'a2', 'a3', 'a4']);
    expect(result.candidate.policy.version).toBe('4.2.0-draft');
    expect(result.candidate.weeks[0]?.workouts[0]?.date).toBe('2027-01-26');
    expect(result.candidate.weeks[0]?.workouts[0]?.steps[0]?.paceRange?.label).toBe('easy');
    const release = {
      goal_family: '5k', goal_distance_m: 5000, policy_id: 'runsensei.event_distance_successor.5k',
      policy_version: '4.2.0-draft', packet_id: '00000000-0000-4000-8000-000000000001',
      packet_digest: 'f'.repeat(64), calendar_digest: '42b10955311d413ad84a801312bca5db4d753721bf36ca704c8ca33798d402f6',
    } as const;
    expect(() => buildActiveDistancePaceRevision(snapshot, result, { ...release, calendar_digest: '0'.repeat(64) }, '2027-01-20T12:00:00Z')).toThrow('Exact coach-reviewed');
    const revision = buildActiveDistancePaceRevision(snapshot, result, release, '2027-01-20T12:00:00Z');
    expect(revision.snapshot.assignments.filter((item) => item.plannedDate < result.cutover).map((item) => item.logicalSessionId)).toEqual(['easy1', 'long1', 'easy2', 'long2']);
    expect(revision.snapshot.assignments.every((item) => item.revisionId === revision.snapshot.revision.id)).toBe(true);
    expect(new Set(revision.snapshot.assignments.map((item) => item.id)).size).toBe(revision.snapshot.assignments.length);
    expect(JSON.parse(revision.snapshot.assignments.find((item) => item.plannedDate >= result.cutover)!.prescriptionJson).week).toBe(3);
  });

  it('does not use skipped sessions as pace evidence', () => {
    expect(proposeActiveDistancePace({ snapshot, draft, logs: [log('l1', 'easy1', '2027-01-05'), log('l2', 'easy2', '2027-01-12')],
      resolutions: [resolution('r1', 'easy1', '2027-01-05'), { ...resolution('r2', 'easy2', '2027-01-12'), kind: 'skipped' }], today: '2027-01-20' }).kind).toBe('no_evidence');
  });

  it('does not increase future work immediately after a skipped workout even with older reliable pace', () => {
    const result = proposeActiveDistancePace({ snapshot, draft,
      logs: [log('l1', 'easy1', '2027-01-05'), log('l2', 'easy2', '2027-01-12')],
      resolutions: [resolution('r1', 'easy1', '2027-01-05'), resolution('r2', 'easy2', '2027-01-12'),
        { ...resolution('r3', 'long2', '2027-01-16'), kind: 'skipped' }], today: '2027-01-20' });
    expect(result.kind).toBe('no_evidence');
  });
});
