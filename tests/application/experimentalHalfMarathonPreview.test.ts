import { openCurrentExperimentalHalfMarathonPreview, openCurrentExperimentalHalfMarathonPreviewWithProvenance } from '@/application/experimentalHalfMarathonPreview';
import { previewIdentityFor } from '@/application/planPreviewIdentity';
import { loadCurrentAccountPlanFacts } from '@/application/planAvailability';
import { emptyFitnessAssessmentDraft } from '@/domain/assessment/types';
import { assessFitness } from '@/domain/assessment/assessFitness';
import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { migrate } from '@/data/migrations';
import { MemoryDatabase } from '../support/memoryDatabase';

jest.mock('@/application/planAvailability', () => ({ loadCurrentAccountPlanFacts: jest.fn() }));
jest.mock('@/data/expoSqliteDatabase', () => ({ openAppDatabase: jest.fn() }));

const mockedFacts = loadCurrentAccountPlanFacts as jest.MockedFunction<typeof loadCurrentAccountPlanFacts>;
let database: MemoryDatabase;

beforeEach(async () => {
  database = new MemoryDatabase();
  await migrate(database, '2027-01-01T00:00:00.000Z');
  (openAppDatabase as jest.Mock).mockResolvedValue(database);
});
function facts(ownerId: string, overrides = {}) { const draft = { ...emptyFitnessAssessmentDraft(ownerId, 'Asia/Calcutta'), goal: 'half_marathon' as const, goalFocus: 'finish' as const, trainingObjective: 'finish' as const, planStartDate: '2027-01-04', trainingDays: [1, 3, 6], minuteLimits: { 1: '75', 3: '75', 6: '100' }, minuteLimitConfirmedDays: [1, 3, 6], interruption: 'none' as const, weeklyMinutes: '110', weeklyDistance: '15', weeklyEvidenceConfirmedAt: '2026-12-30', currentCapabilityConfirmedAt: '2026-12-30', currentTrainingStatus: 'currently_training' as const, lastRunningDate: '2026-12-30', interruptionReason: 'schedule_or_travel' as const, longestSessionMinutes: '45', longestSessionDate: '2026-12-30', comfortableRunMinutes: '40', ...overrides }; return { ownerId, draft, assessment: assessFitness(draft, '2027-01-01T00:00:00.000Z'), activeSnapshot: null }; }

describe('experimental half-marathon preview application adapter', () => {
  it('returns provenance from the exact facts used for an applicable result', async () => {
    const value = facts('account-provenance');
    mockedFacts.mockResolvedValue(value);
    const result = await openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01');
    expect(result.previewContext).toEqual(previewIdentityFor(value.ownerId, value.draft, expect.any(String), '2027-01-01'));
    expect(result).toMatchObject({ source: 'half_marathon', value: { kind: 'simulation' } });
  });
  it('preserves foundation-blocker provenance from the actual loaded 10K facts', async () => {
    const value = facts('account-foundation', { goal: '10k', foundationEvidenceConfirmedAt: '2027-01-01', foundationFrequency: null });
    value.assessment = assessFitness(value.draft, '2027-01-01T00:00:00.000Z');
    mockedFacts.mockResolvedValue(value);
    await expect(openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01')).resolves.toMatchObject({ source: 'foundation', previewContext: { ownerId: 'account-foundation', goal: '10k' }, value: { kind: 'blocked', reasonCodes: ['foundation_frequency_required'] } });
  });
  it('routes confirmed current running to a validated foundation preview without using historical longest capacity', async () => {
    const value = facts('foundation-account', { weeklyMinutes: '50', comfortableRunMinutes: '45', longestSessionMinutes: '75', longestSessionDate: '2025-01-01', currentCapabilityConfirmedAt: '', foundationEvidenceConfirmedAt: '2027-01-01', trainingDays: [0, 1, 3, 6], minuteLimits: { 0: '30', 1: '30', 3: '30', 6: '30' }, minuteLimitConfirmedDays: [0, 1, 3, 6] });
    mockedFacts.mockResolvedValue(value);
    value.draft.foundationFrequency = 3;
    value.pathwayIntent = { ownerId: value.ownerId, goal: 'half_marathon', choice: 'foundation', schemaVersion: 1, revision: 1, updatedAt: '2027-01-01T00:00:00.000Z' };
    value.assessment = assessFitness(value.draft);
    const result = await openCurrentExperimentalHalfMarathonPreview();
    expect(result).toMatchObject({ kind: 'foundation_program', validation: { valid: true }, researchOnly: true, productionEligible: false });
    if (result.kind === 'foundation_program') {
      expect(result.weeks).toHaveLength(4);
      expect(result.workouts).toHaveLength(12);
      expect(result.workouts.filter((workout) => workout.week === 1).map((workout) => workout.date)).toEqual(['2027-01-05', '2027-01-07', '2027-01-10']);
      expect(result.workouts.filter((workout) => workout.week === 1).map((workout) => workout.target)).toEqual(Array(3).fill({ kind: 'duration_seconds', value: 1600 }));
    }
    expect(value.draft.longestSessionMinutes).toBe('75');
    expect(value.draft.goal).toBe('half_marathon');
  });
  it('uses explicit event preparation instead of historical foundation confirmation', async () => {
    const value = facts('event-choice', { foundationEvidenceConfirmedAt: '2027-01-01' });
    value.pathwayIntent = { ownerId: 'event-choice', goal: 'half_marathon', choice: 'event_preparation', schemaVersion: 1, revision: 2, updatedAt: '2027-01-01T00:00:00.000Z' };
    mockedFacts.mockResolvedValue(value);
    const result = await openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01');
    expect(result).toMatchObject({ source: 'half_marathon', previewContext: { pathwayChoice: 'event_preparation', pathwayRevision: 2 }, value: { kind: 'simulation', policy: { version: '2.0.0-draft' } } });
    expect(value.draft.foundationEvidenceConfirmedAt).toBe('2027-01-01');
  });
  it('does not treat a legacy foundation-evidence confirmation as an implicit half-marathon pathway choice', async () => {
    const value = facts('legacy-half-marathon', { foundationEvidenceConfirmedAt: '2027-01-01', foundationFrequency: 3 });
    mockedFacts.mockResolvedValue(value);
    await expect(openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01')).resolves.toMatchObject({
      source: 'half_marathon',
      previewContext: { pathwayChoice: null },
      value: { kind: 'simulation', policy: { version: '2.0.0-draft' } },
    });
  });
  it('uses explicit foundation even where the historical confirmation is absent', async () => {
    const value = facts('foundation-choice', { foundationEvidenceConfirmedAt: '' });
    value.pathwayIntent = { ownerId: 'foundation-choice', goal: 'half_marathon', choice: 'foundation', schemaVersion: 1, revision: 1, updatedAt: '2027-01-01T00:00:00.000Z' };
    mockedFacts.mockResolvedValue(value);
    await expect(openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01')).resolves.toMatchObject({ source: 'foundation', value: { kind: 'blocked', reasonCodes: ['current_foundation_evidence_required'] } });
  });
  it('uses actual saved foundation confirmation for an explicit foundation request', async () => {
    const value = facts('foundation-confirmed', { foundationEvidenceConfirmedAt: '2027-01-01', foundationFrequency: 3 });
    value.pathwayIntent = { ownerId: 'foundation-confirmed', goal: 'half_marathon', choice: 'foundation', schemaVersion: 1, revision: 1, updatedAt: '2027-01-01T00:00:00.000Z' };
    mockedFacts.mockResolvedValue(value);
    await expect(openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01')).resolves.toMatchObject({ source: 'foundation', value: { kind: 'foundation_program', researchOnly: true, productionEligible: false } });
    expect(value.draft.foundationEvidenceConfirmedAt).toBe('2027-01-01');
  });
  it('switches only between the current account’s committed foundation and event intents', async () => {
    const value = facts('pathway-switch', { foundationEvidenceConfirmedAt: '2027-01-01', foundationFrequency: 3 });
    mockedFacts.mockResolvedValue(value);

    value.pathwayIntent = { ownerId: value.ownerId, goal: 'half_marathon', choice: 'foundation', schemaVersion: 1, revision: 1, updatedAt: '2027-01-01T00:00:00.000Z' };
    await expect(openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01')).resolves.toMatchObject({ source: 'foundation', previewContext: { pathwayChoice: 'foundation', pathwayRevision: 1 }, value: { kind: 'foundation_program' } });

    value.pathwayIntent = { ...value.pathwayIntent, choice: 'event_preparation', revision: 2 };
    await expect(openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01')).resolves.toMatchObject({ source: 'half_marathon', previewContext: { pathwayChoice: 'event_preparation', pathwayRevision: 2 }, value: { kind: 'simulation', policy: { version: '2.0.0-draft' } } });

    value.pathwayIntent = { ...value.pathwayIntent, choice: 'foundation', revision: 3 };
    await expect(openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01')).resolves.toMatchObject({ source: 'foundation', previewContext: { pathwayChoice: 'foundation', pathwayRevision: 3 }, value: { kind: 'foundation_program' } });

    value.pathwayIntent = { ...value.pathwayIntent, choice: 'event_preparation', revision: 4 };
    await expect(openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01')).resolves.toMatchObject({ source: 'half_marathon', previewContext: { pathwayChoice: 'event_preparation', pathwayRevision: 4 }, value: { kind: 'simulation', policy: { version: '2.0.0-draft' } } });
  });
  afterEach(() => jest.resetAllMocks());
  it('takes an eligible persisted assessment through readiness, policy selection, scheduling, validation, and a complete sixteen-week preview without persistence', async () => {
    mockedFacts.mockResolvedValue(facts('account-a'));
    const result = await openCurrentExperimentalHalfMarathonPreview();
    expect(result).toMatchObject({ kind: 'simulation', researchOnly: true, productionEligible: false });
    if (result.kind === 'simulation') {
      expect(result.policy.version).toBe('2.0.0-draft');
      expect(result.weeks).toHaveLength(16);
      expect(result.weeks.flatMap((week) => week.workouts)).toHaveLength(32);
      expect(result.validation).toEqual({ valid: true, issues: [] });
      expect(result.diagnostics.readiness).toMatchObject({ state: 'ready_for_supported_preparation' });
    }
    expect(mockedFacts).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(result)).not.toContain('activeRevisionId');
  });
  it('supports an explicit improve-performance objective with three required sessions', async () => {
    const value = facts('objective-performance', { trainingObjective: 'improve_performance', preferredTrainingFrequency: 3 });
    mockedFacts.mockResolvedValue(value);
    const result = await openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01');
    expect(result).toMatchObject({ source: 'half_marathon', value: { kind: 'simulation', band: 'successor_performance_3_day' } });
    if (result.value.kind === 'simulation') expect(result.value.weeks.flatMap((week) => week.workouts).every((workout) => workout.requirement === 'required')).toBe(true);
  });
  it('selects the fourteen-week successor for a compatible fixed event date', async () => {
    const value = facts('fixed-fourteen', { goalDateFixed: true, goalDate: '2027-04-08', trainingDays: [1, 3], preferredTrainingFrequency: 2 });
    value.assessment = assessFitness(value.draft, '2027-01-01T00:00:00.000Z');
    mockedFacts.mockResolvedValue(value);
    const result = await openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01');
    expect(result).toMatchObject({ source: 'half_marathon', value: { kind: 'simulation', band: 'successor_finish_2_day' } });
    if (result.value.kind === 'simulation') expect(result.value.weeks).toHaveLength(14);
  });

  it('prioritizes reliable recent performance evidence for pace ranges', async () => {
    const value = facts('paced-half', {
      trainingObjective: 'improve_performance', preferredTrainingFrequency: 3,
      performanceDistanceMeters: '5000', performanceSeconds: '1500', performanceDate: '2026-12-20',
      performanceKind: 'time_trial', performanceEffort: 'hard', performanceQuality: 'reliable',
    });
    value.assessment = assessFitness(value.draft, '2027-01-01T00:00:00.000Z');
    mockedFacts.mockResolvedValue(value);
    const result = await openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01');
    if (result.value.kind !== 'simulation') throw new Error('Expected paced half-marathon simulation');
    expect(result.value.weeks[0]?.workouts.find((workout) => workout.role === 'easy')?.steps[0]?.paceRange?.label).toBe('easy');
  });
  it('adds estimated pace ranges from onboarding time and distance when performance evidence is unavailable', async () => {
    const value = facts('aggregate-paced-half', { weeklyDistance: '18', weeklyDistanceUnit: 'km' });
    value.assessment = assessFitness(value.draft, '2027-01-01T00:00:00.000Z');
    mockedFacts.mockResolvedValue(value);
    const result = await openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01');
    if (result.value.kind !== 'simulation') throw new Error('Expected paced half-marathon simulation');
    const easy = result.value.weeks[0]?.workouts.find((workout) => workout.role === 'easy');
    const long = result.value.weeks[0]?.workouts.find((workout) => workout.role === 'long');
    expect(easy?.steps[0]?.paceRange?.label).toBe('easy');
    expect(long?.steps[0]?.paceRange?.label).toBe('easy');
  });
  it('requires an explicit objective when it is unknown', async () => {
    const trainingObjective = 'unknown' as const;
    const value = facts(`objective-${trainingObjective}`, { trainingObjective });
    mockedFacts.mockResolvedValue(value);
    await expect(openCurrentExperimentalHalfMarathonPreviewWithProvenance('2027-01-01')).resolves.toMatchObject({
      source: 'half_marathon',
      value: { kind: 'unavailable', reasonCodes: ['training_objective_required'], researchOnly: true, productionEligible: false },
    });
  });
  it('uses the calendar-only successor when daily time limits were not collected', async () => {
    mockedFacts.mockResolvedValue(facts('account-calendar-only', { minuteLimits: {}, minuteLimitConfirmedDays: [] }));
    const result = await openCurrentExperimentalHalfMarathonPreview();
    expect(result).toMatchObject({ kind: 'simulation', policy: { version: '2.0.0-draft' }, researchOnly: true, productionEligible: false });
    if (result.kind === 'simulation') {
      expect(result.weeks.flatMap((week) => week.workouts)).toHaveLength(32);
      expect(result.weeks.every((week) => week.warnings?.includes('personal_time_availability_not_assessed') === true)).toBe(true);
    }
  });
  it('does not treat a record timestamp-only change as changed runner evidence', async () => {
    const value = facts('account-a');
    value.draft.updatedAt = '2027-01-02T10:00:00.000Z';
    mockedFacts.mockResolvedValue(value);
    await expect(openCurrentExperimentalHalfMarathonPreview()).resolves.toMatchObject({ kind: 'simulation' });
  });
  it('supports two required finish sessions without changing saved facts', async () => { const value = facts('account-b', { trainingDays: [1, 3], preferredTrainingFrequency: 2 }); mockedFacts.mockResolvedValue(value); const result = await openCurrentExperimentalHalfMarathonPreview(); expect(result).toMatchObject({ kind: 'simulation', band: 'successor_finish_2_day' }); if (result.kind === 'simulation') expect(result.weeks.flatMap((week) => week.workouts)).toHaveLength(32); expect(value.draft.trainingDays).toEqual([1, 3]); });
  it('shows exact missing evidence instead of collapsing an insufficient assessment', async () => { const value = facts('account-b', { weeklyMinutes: '', weeklyDistance: '', longestSessionMinutes: '', comfortableRunMinutes: '' }); value.assessment = assessFitness(value.draft, '2027-01-01T00:00:00.000Z'); mockedFacts.mockResolvedValue(value); await expect(openCurrentExperimentalHalfMarathonPreview()).resolves.toMatchObject({ kind: 'unavailable', reasonCodes: ['assessment_insufficient_information'], missingEvidence: expect.arrayContaining(['recent weekly running', 'recent longest session', 'comfortable continuous running duration']) }); });
  it('requires a fresh review after saved answers change', async () => { const value = facts('account-b'); value.draft.weeklyMinutes = '140'; mockedFacts.mockResolvedValue(value); await expect(openCurrentExperimentalHalfMarathonPreview()).resolves.toMatchObject({ kind: 'unavailable', reasonCodes: ['assessment_outdated'] }); });
  it('does not run for a different saved goal', async () => { mockedFacts.mockResolvedValue(facts('account-c', { goal: '10k' })); expect(await openCurrentExperimentalHalfMarathonPreview()).toMatchObject({ kind: 'unavailable', reasonCodes: ['goal_not_half_marathon'] }); });
  it('uses explicitly confirmed current capacity instead of rejecting older historical dates', async () => { mockedFacts.mockResolvedValue(facts('account-d', { weeklyEvidenceConfirmedAt: '2027-01-01', currentCapabilityConfirmedAt: '2027-01-01', longestSessionDate: '2026-10-01' })); const result = await openCurrentExperimentalHalfMarathonPreview(); expect(result).toMatchObject({ kind: 'simulation', researchOnly: true, productionEligible: false }); if (result.kind === 'simulation') expect(result.diagnostics.readiness).toMatchObject({ state: 'ready_for_supported_preparation' }); });
  it('returns a source-aware return-to-running policy gap rather than stale evidence', async () => { const value = facts('account-e', { currentTrainingStatus: 'returning_after_break', lastRunningDate: '2026-08-01', interruption: 'over_four_weeks' as const }); value.assessment = assessFitness(value.draft, '2027-01-01T00:00:00.000Z'); mockedFacts.mockResolvedValue(value); await expect(openCurrentExperimentalHalfMarathonPreview()).resolves.toMatchObject({ kind: 'unavailable', reasonCodes: ['return_to_running_pathway_not_authored'], readiness: { state: 'returning_after_break', productionEligible: false } }); });
});
