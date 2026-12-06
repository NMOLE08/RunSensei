import { create10kCandidatePolicy, createMarathonCandidatePolicy, generateEventDistanceCandidate } from '@/application/eventDistanceCandidate';
import { assessFitness } from '@/domain/assessment/assessFitness';
import { emptyFitnessAssessmentDraft, type FitnessAssessmentDraft } from '@/domain/assessment/types';
import { validateMultiDistancePolicy } from '@/domain/planning/multiDistancePolicy';

function draft(goal: '5k' | '10k' | 'half_marathon' | 'marathon', overrides: Partial<FitnessAssessmentDraft> = {}): FitnessAssessmentDraft {
  return {
    ...emptyFitnessAssessmentDraft('runner-a', 'Asia/Calcutta'), goal,
    trainingObjective: 'finish', currentTrainingStatus: 'first_time_runner', interruption: 'none',
    planStartDate: '2026-11-30', trainingDays: [3, 6], preferredTrainingFrequency: 2, ...overrides,
  };
}
function generate(value: FitnessAssessmentDraft) {
  return generateEventDistanceCandidate(value, assessFitness(value, '2026-11-27T00:00:00.000Z'));
}

describe('dynamic event-distance candidates', () => {
  it.each(['5k', '10k', 'half_marathon', 'marathon'] as const)('opens a v4.2 %s plan between comfort and longest session', (goal) => {
    const value = draft(goal, { currentTrainingStatus: 'currently_training', comfortableRunMinutes: '30',
      longestSessionMinutes: '60', longestSessionDate: '2026-11-20', weeklyMinutes: '120', weeklyDistance: '15' });
    const result = generateEventDistanceCandidate(value, assessFitness(value, '2026-11-27T00:00:00.000Z'),
      { easyBuildProgression: 'eight_percent' });
    if (!result || result.kind !== 'plan') throw new Error(`Expected ${goal} v4.2 candidate`);
    expect(result.policy.version).toBe('4.2.0-draft');
    expect(result.weeks[0].workouts.find((workout) => workout.role === 'long')?.target).toEqual({ kind: 'duration_seconds', value: 38 * 60 });
    expect(result.weeks[0].workouts.find((workout) => workout.role === 'easy')?.steps[0].paceRange?.label).toBe('easy');
    expect(result.weeks.at(-1)?.workouts.some((workout) => workout.role === 'event')).toBe(true);
  });

  it.each(['5k', '10k', 'half_marathon', 'marathon'] as const)('does not copy a 200-minute one-off %s history into the first long run', (goal) => {
    const value = draft(goal, { currentTrainingStatus: 'currently_training', comfortableRunMinutes: '60',
      longestSessionMinutes: '200', longestSessionDate: '2026-11-20', weeklyMinutes: '120', weeklyDistance: '15' });
    const result = generateEventDistanceCandidate(value, assessFitness(value, '2026-11-27T00:00:00.000Z'),
      { easyBuildProgression: 'eight_percent' });
    if (!result || result.kind !== 'plan') throw new Error(`Expected ${goal} v4.2 candidate`);
    expect(result.weeks[0].workouts.find((workout) => workout.role === 'long')?.target).toEqual({ kind: 'duration_seconds', value: 75 * 60 });
    expect(result.weeks[0].workouts.some((workout) => workout.role === 'easy')).toBe(true);
  });
  it.each([
    ['5k', 5_000, 16], ['10k', 10_000, 28], ['half_marathon', 21_097.5, 40], ['marathon', 42_195, 52],
  ] as const)('starts a no-history %s runner with a 20-minute run/walk and reaches the full goal duration', (goal, meters, expectedWeeks) => {
    const result = generate(draft(goal));
    if (!result || result.kind !== 'plan') throw new Error(`Expected ${goal} candidate`);
    expect(result.weeks).toHaveLength(expectedWeeks);
    expect(result.policy.version).toBe('4.1.0-draft');
    expect(result.policy.releaseAuthorized).toBe(false);
    expect(validateMultiDistancePolicy(result.policy)).toEqual([]);
    expect(result.weeks[0].workouts.map((workout) => workout.role).sort()).toEqual(['easy', 'long']);
    expect(result.weeks[0].workouts.find((workout) => workout.role === 'long')?.purpose).toBe('Long easy run/walk');
    expect(result.weeks[0].workouts.find((workout) => workout.role === 'long')?.target).toEqual({ kind: 'duration_seconds', value: 20 * 60 });
    const peak = result.weeks.at(-3)?.workouts.find((workout) => workout.role === 'long');
    const peakMinutes = peak?.target.kind === 'duration_seconds' ? peak.target.value / 60 : 0;
    expect(peakMinutes).toBeGreaterThanOrEqual(meters * 480 / 60_000);
    expect(result.weeks.at(-1)?.workouts.find((workout) => workout.role === 'event')?.target).toEqual({ kind: 'distance_meters', value: meters });
    expect(result.weeks.flatMap((week) => week.workouts).flatMap((workout) => workout.steps).every((step) => step.paceRange === undefined)).toBe(true);
  });

  it.each(['5k', '10k', 'half_marathon', 'marathon'] as const)('keeps easy, quality and long work for a %s performance goal', (goal) => {
    const result = generate(draft(goal, { trainingObjective: 'improve_performance', trainingDays: [1, 3, 6], preferredTrainingFrequency: 3 }));
    if (!result || result.kind !== 'plan') throw new Error(`Expected ${goal} performance candidate`);
    expect(result.weeks[0].workouts.map((workout) => workout.role).sort()).toEqual(['easy', 'long', 'quality']);
    expect(result.weeks[0].workouts).toHaveLength(3);
    expect(result.weeks[0].workouts.find((workout) => workout.role === 'quality')?.steps.some((step) => step.instruction.toLowerCase().includes('4x4'))).toBe(false);
  });

  it('asks for enough distinct days instead of dropping easy or quality work', () => {
    expect(generate(draft('10k', { trainingDays: [6] }))).toMatchObject({ kind: 'blocked', reasonCodes: expect.arrayContaining(['insufficient_available_days']) });
    expect(generate(draft('10k', { trainingObjective: 'improve_performance', trainingDays: [3, 6], preferredTrainingFrequency: 3 }))).toMatchObject({ kind: 'blocked', reasonCodes: expect.arrayContaining(['insufficient_available_days']) });
    expect(generate(draft('10k', { trainingObjective: 'improve_performance', trainingDays: [1, 3, 6], preferredTrainingFrequency: 2 }))).toMatchObject({ kind: 'blocked', reasonCodes: expect.arrayContaining(['insufficient_preferred_frequency']) });
  });

  it('accepts low weekly running with two genuine training days', () => {
    const value = draft('10k', { currentTrainingStatus: 'currently_training', longestSessionMinutes: '30', weeklyMinutes: '15', comfortableRunMinutes: '5', trainingDays: [1, 6], preferredTrainingFrequency: 2 });
    const result = generate(value);
    if (!result || result.kind !== 'plan') throw new Error('Expected 10K candidate');
    expect(result.weeks[0].workouts.find((workout) => workout.role === 'long')?.target).toEqual({ kind: 'duration_seconds', value: 30 * 60 });
    expect(result.weeks.every((week) => week.workouts.length === 2)).toBe(true);
  });

  it('does not use unconfirmed historical performance for a returning runner', () => {
    const value = draft('half_marathon', { currentTrainingStatus: 'returning_after_break', interruption: 'over_four_weeks', longestSessionMinutes: '90', weeklyMinutes: '90', weeklyDistance: '18', performanceDistanceMeters: '5000', performanceSeconds: '1500', performanceDate: '2026-11-20', performanceKind: 'time_trial', performanceEffort: 'hard', performanceQuality: 'reliable' });
    const result = generate(value);
    if (!result || result.kind !== 'plan') throw new Error('Expected returning candidate');
    expect(result.weeks[0].workouts.find((workout) => workout.role === 'long')?.target).toEqual({ kind: 'duration_seconds', value: 20 * 60 });
    expect(result.weeks[0].workouts.flatMap((workout) => workout.steps).every((step) => step.paceRange === undefined)).toBe(true);
  });

  it('uses measured pace when present and keeps target time separate', () => {
    const base = draft('10k', { currentTrainingStatus: 'currently_training', longestSessionMinutes: '50', trainingDays: [1, 3, 6], preferredTrainingFrequency: 3, weeklyMinutes: '150' });
    const fallback = generate(base); const measured = generate({ ...base, weeklyDistance: '25' });
    if (!fallback || fallback.kind !== 'plan' || !measured || measured.kind !== 'plan') throw new Error('Expected 10K candidates');
    expect(measured.weeks.length).toBeLessThan(fallback.weeks.length);
    expect(measured.weeks[0].workouts.find((workout) => workout.role === 'easy')?.steps[0].paceRange?.label).toBe('easy');
    const goalOnly = generate({ ...base, targetTimeSeconds: '3600' });
    if (!goalOnly || goalOnly.kind !== 'plan') throw new Error('Expected target-time candidate');
    expect(goalOnly.weeks.flatMap((week) => week.workouts).filter((workout) => workout.role !== 'event').flatMap((workout) => workout.steps).every((step) => step.paceRange === undefined)).toBe(true);
  });

  it('holds a too-soon fixed date or health concern', () => {
    expect(generate(draft('marathon', { goalDateFixed: true, goalDate: '2026-12-20' }))).toMatchObject({ kind: 'blocked', reasonCodes: expect.arrayContaining(['insufficient_lead_time']) });
    expect(generate(draft('5k', { healthConcern: true }))).toMatchObject({ kind: 'blocked', reasonCodes: ['health_review_required'] });
  });

  it('is deterministic and retains legacy authored policy constructors', () => {
    const value = draft('10k', { currentTrainingStatus: 'currently_training', longestSessionMinutes: '50' });
    expect(generate(value)).toEqual(generate(value));
    expect(validateMultiDistancePolicy(create10kCandidatePolicy())).toEqual([]);
    expect(validateMultiDistancePolicy(createMarathonCandidatePolicy())).toEqual([]);
  });
});
