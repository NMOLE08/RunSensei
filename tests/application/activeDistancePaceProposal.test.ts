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
const log = (id: string, sessionId: string, date: `${number}-${number}-${number}`, overrides: Partial<ActivityLog> = {}): ActivityLog => ({ id, previousVersionId: null, sessionId, actualDate: date,
  durationSeconds: 1344, distanceMeters: 3200, intendedEffort: 'easy', reportedEffort: JSON.stringify({ version: 1, exertion: null, comparison: 'expected', continuousGps: true }), source: 'gps', reasonsJson: '[]', concernFlagsJson: '[]', createdAt: `${date}T12:00:00Z`, ...overrides });
const resolution = (id: string, sessionId: string, date: string): SessionResolution => ({ id, sessionId, revisionId: 'rev1', kind: 'completed', reason: null, eventId: id, createdAt: `${date}T12:01:00Z` });
const feedback = (comparison: 'easier' | 'expected' | 'harder', overrides: Record<string, unknown> = {}): string => JSON.stringify({ version: 1, exertion: null, comparison, continuousGps: true, ...overrides });
const expectReasonCode = (result: ReturnType<typeof proposeActiveDistancePace>, reasonCode: string) => {
  expect(result.kind).toBe('no_evidence');
  expect((result as unknown as { reasonCode?: string }).reasonCode).toBe(reasonCode);
};

describe('active distance pace proposal', () => {
  it('does not use a short falsely completed long run as baseline evidence', () => {
    const baseLogs = [log('l1', 'easy1', '2027-01-05'), log('l2', 'easy2', '2027-01-12')];
    const baseRes = [resolution('r1', 'easy1', '2027-01-05'), resolution('r2', 'easy2', '2027-01-12')];
    const withFalseLongLogs = [log('l1', 'easy1', '2027-01-05'), log('short', 'long2', '2027-01-16', { durationSeconds: 13, distanceMeters: 31 }), log('l2', 'easy2', '2027-01-19')];
    const withFalseLongRes = [resolution('r1', 'easy1', '2027-01-05'), resolution('r3', 'long2', '2027-01-16'), resolution('r2', 'easy2', '2027-01-19')];
    const base = proposeActiveDistancePace({ snapshot, draft, logs: baseLogs, resolutions: baseRes, today: '2027-01-20' });
    const withFalse = proposeActiveDistancePace({ snapshot, draft, logs: withFalseLongLogs, resolutions: withFalseLongRes, today: '2027-01-20' });
    expect(base.kind).toBe('proposal');
    expect(withFalse.kind).toBe('proposal');
    if (base.kind !== 'proposal' || withFalse.kind !== 'proposal') throw new Error('Expected proposals');
    expect(withFalse.candidate.weeks).toEqual(base.candidate.weeks);
  });
  it.each([
    ['a long workout with an easy effort label', 'long2', '2027-01-16', 2100, 5000],
    ['an easy workout short of its target', 'easy2', '2027-01-12', 126, 300],
  ] as const)('excludes %s from pace evidence', (_label, sessionId, day, durationSeconds, distanceMeters) => {
    const result = proposeActiveDistancePace({ snapshot, draft,
      logs: [log('l1', 'easy1', '2027-01-05'), log('l2', sessionId, day, { durationSeconds, distanceMeters })],
      resolutions: [resolution('r1', 'easy1', '2027-01-05'), resolution('r2', sessionId, day)], today: '2027-01-20' });
    expect(result.kind).toBe('no_evidence');
  });

  it('excludes older harder feedback from the pace pair', () => {
    const result = proposeActiveDistancePace({ snapshot, draft,
      logs: [log('l1', 'easy1', '2027-01-05', { reportedEffort: feedback('harder') }), log('l2', 'easy2', '2027-01-12')],
      resolutions: [resolution('r1', 'easy1', '2027-01-05'), resolution('r2', 'easy2', '2027-01-12')], today: '2027-01-20' });
    expect(result.kind).toBe('no_evidence');
  });

  it('uses a harder check-in to withhold a pace revision', () => {
    const result = proposeActiveDistancePace({ snapshot, draft,
      logs: [log('l1', 'easy1', '2027-01-05'), log('l2', 'easy2', '2027-01-12', { reportedEffort: feedback('harder') })],
      resolutions: [resolution('r1', 'easy1', '2027-01-05'), resolution('r2', 'easy2', '2027-01-12')], today: '2027-01-20' });
    expectReasonCode(result, 'harder_than_expected');
  });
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
    expect(result.candidate.policy.version).toBe(snapshot.revision.ruleVersion);
    // pace-only: dates/targets/roles/logical IDs unchanged, revision past/future, number of weeks unchanged, unrelated steps unchanged
    expect(result.newWeekCount).toBe(result.oldWeekCount);
    const futureAssignments = result.paceOnlyAssignments ?? [];
    expect(futureAssignments.length).toBeGreaterThan(0);
    const firstFuture = futureAssignments[0]!;
    expect(firstFuture.plannedDate).toBe('2027-01-26');
    expect(firstFuture.role).toBe('easy');
    expect(firstFuture.logicalSessionId).toBe('easy3');
    const steps = JSON.parse(firstFuture.prescriptionJson).steps as { durationSeconds: number; paceRange?: { label?: string }; instruction?: string }[];
    expect(steps[0]?.durationSeconds).toBe(24 * 60);
    expect(steps[0]?.paceRange?.label).toBe('easy');
    expect(steps[0]?.instruction).toBe('Easy running');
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

  it.each(['5k', '10k', 'half_marathon', 'marathon'] as const)('shortens %s after two faster long runs finishing early at full distance', (goal) => {
    const waiting = snapshot.assignments.at(-1)!;
    const longPlan = { ...snapshot, assignments: [...snapshot.assignments.slice(0, -1),
      { ...waiting, plannedDate: '2028-07-11' as const, prescriptionJson: prescription(80, 25) }] };
    const profile = { ...draft, goal, trainingDays: [1, 3, 6], preferredTrainingFrequency: (goal === 'marathon' ? 3 : 2) as 2 | 3 };
    const result = proposeActiveDistancePace({ snapshot: longPlan, draft: profile,
      logs: [
        log('l1', 'long1', '2027-01-09', { durationSeconds: 1575, distanceMeters: 3750, reportedEffort: feedback('easier') }),
        log('l2', 'long2', '2027-01-16', { durationSeconds: 1680, distanceMeters: 4000 }),
      ],
      resolutions: [resolution('r1', 'long1', '2027-01-09'), resolution('r2', 'long2', '2027-01-16')], today: '2027-01-20' });
    expect(result.kind).toBe('proposal');
    if (result.kind !== 'proposal') throw new Error('Expected long-run revision');
    expect(result.adaptation).toBe('completed_long_run_pace');
    expect(result.newEasyPaceSecondsPerKm).toBe(420);
    expect(result.newWeekCount).toBeLessThan(result.oldWeekCount);
    expect(result.frozen.map((item) => item.logicalSessionId)).toEqual(['easy1', 'long1', 'easy2', 'long2']);
  });

  it.each(['paused', 'partial', 'skipped'] as const)('does not shorten the plan when a long run was %s', (state) => {
    const result = proposeActiveDistancePace({ snapshot, draft,
      logs: [log('l1', 'long1', '2027-01-09', { durationSeconds: 1575, distanceMeters: 3750 }),
        log('l2', 'long2', '2027-01-16', { durationSeconds: 1680, distanceMeters: 4000,
          reportedEffort: feedback('expected', { continuousGps: state === 'paused' ? undefined : true }) })],
      resolutions: [resolution('r1', 'long1', '2027-01-09'), { ...resolution('r2', 'long2', '2027-01-16'), kind: state === 'paused' ? 'completed' : state }], today: '2027-01-20' });
    expect(result.kind).toBe('no_evidence');
  });

  it('slows pace without moving any workouts after a completed harder GPS run', () => {
    const result = proposeActiveDistancePace({ snapshot, draft,
      logs: [log('slow', 'easy2', '2027-01-12', { durationSeconds: 1620, distanceMeters: 3000, reportedEffort: feedback('harder') })],
      resolutions: [resolution('r1', 'easy2', '2027-01-12')], today: '2027-01-20' });
    expect(result).toMatchObject({ kind: 'proposal', adaptation: 'slower_run_pace', newEasyPaceSecondsPerKm: 540, oldWeekCount: 3, newWeekCount: 3 });
  });

  it('rebuilds from reported comfortable distance after a harder partial run and keeps pace', () => {
    const result = proposeActiveDistancePace({ snapshot, draft,
      logs: [log('short', 'long2', '2027-01-16', { durationSeconds: 900, distanceMeters: 1800, reportedEffort: feedback('harder', { comfortableDistanceMeters: 1500 }) })],
      resolutions: [{ ...resolution('r1', 'long2', '2027-01-16'), kind: 'partial' }], today: '2027-01-20' });
    expect(result).toMatchObject({ kind: 'proposal', adaptation: 'comfortable_distance', newEasyPaceSecondsPerKm: 480 });
    if (result.kind !== 'proposal') throw new Error('Expected comfortable distance revision');
    expect(result.candidate.weeks[0]?.workouts.find((workout) => workout.role === 'long')?.target).toEqual({ kind: 'duration_seconds', value: 720 });
    expect(result.newWeekCount).toBeGreaterThanOrEqual(result.oldWeekCount);
  });

  it('does not pair two fast long runs across a missed long run', () => {
    const missed = { ...snapshot.assignments[1]!, id: 'missed', logicalSessionId: 'missed', plannedDate: '2027-01-13' as const };
    const result = proposeActiveDistancePace({ snapshot: { ...snapshot, assignments: [...snapshot.assignments, missed] }, draft,
      logs: [log('l1', 'long1', '2027-01-09', { durationSeconds: 1575, distanceMeters: 3750 }),
        log('l2', 'long2', '2027-01-16', { durationSeconds: 1680, distanceMeters: 4000 })],
      resolutions: [resolution('r1', 'long1', '2027-01-09'), { ...resolution('r2', 'missed', '2027-01-13'), kind: 'skipped' },
        resolution('r3', 'long2', '2027-01-16')], today: '2027-01-20' });
    expect(result.kind).toBe('no_evidence');
  });

  it('uses the same calendar when the race date is fixed', () => {
    const fixedDraft = { ...draft, goalDateFixed: true, goalDate: '2027-02-06' };
    const result = proposeActiveDistancePace({ snapshot, draft: fixedDraft,
      logs: [log('l1', 'long1', '2027-01-09', { durationSeconds: 1575, distanceMeters: 3750 }),
        log('l2', 'long2', '2027-01-16', { durationSeconds: 1680, distanceMeters: 4000 })],
      resolutions: [resolution('r1', 'long1', '2027-01-09'), resolution('r2', 'long2', '2027-01-16')], today: '2027-01-20' });
    expect(result).toMatchObject({ kind: 'proposal', adaptation: 'completed_long_run_pace', oldWeekCount: 3, newWeekCount: 3 });
    if (result.kind !== 'proposal') throw new Error('Expected pace-only revision');
    expect(result.paceOnlyAssignments?.map((item) => item.plannedDate)).toEqual(['2027-01-26']);
  });
});
