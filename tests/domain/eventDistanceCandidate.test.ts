import { create10kCandidatePolicy, createMarathonCandidatePolicy, generateEventDistanceCandidate } from '@/application/eventDistanceCandidate';
import { internalBeginner5kCoachingReview } from '@/config/internalCoachingReview';
import { emptyFitnessAssessmentDraft, type FitnessAssessmentResult } from '@/domain/assessment/types';
import { validateMultiDistancePolicy } from '@/domain/planning/multiDistancePolicy';

const assessment: FitnessAssessmentResult = {
  version: 'system-a-v1', code: 'eligible_for_policy_selection', classification: 'intermediate', confidence: 'reliable',
  reasons: [], missing: [], alternatives: [], inputFingerprint: 'candidate-input', createdAt: '2026-11-27T00:00:00.000Z',
};

function draft(goal: '5k' | '10k' | 'marathon', overrides: Partial<ReturnType<typeof emptyFitnessAssessmentDraft>> = {}) {
  return {
    ...emptyFitnessAssessmentDraft('runner-a', 'Asia/Calcutta'),
    goal,
    trainingObjective: 'finish' as const,
    currentTrainingStatus: 'currently_training' as const,
    interruption: 'none' as const,
    planStartDate: '2026-11-30',
    trainingDays: [1, 3, 5, 6],
    preferredTrainingFrequency: 3 as const,
    preferredLongDay: 6,
    weeklyMinutes: goal === '5k' ? '90' : goal === '10k' ? '150' : '240',
    longestSessionMinutes: goal === '5k' ? '35' : goal === '10k' ? '60' : '90',
    comfortableRunMinutes: goal === '5k' ? '30' : goal === '10k' ? '40' : '60',
    currentCapabilityConfirmedAt: '2026-11-27',
    ...overrides,
  };
}

describe('event-distance review candidates', () => {
  it('builds an established-runner two-day 5K finish plan and three-day performance plan', () => {
    const finish = generateEventDistanceCandidate(draft('5k', { trainingDays: [1, 6], preferredTrainingFrequency: 2 }), assessment);
    expect(finish).toMatchObject({ kind: 'plan', goalFamily: '5k', title: '12-week 5K plan' });
    if (!finish || finish.kind !== 'plan') throw new Error('Expected 5K finish plan');
    expect(finish.weeks.flatMap((week) => week.workouts)).toHaveLength(24);
    const performance = generateEventDistanceCandidate(draft('5k', { trainingObjective: 'improve_performance' }), assessment);
    if (!performance || performance.kind !== 'plan') throw new Error('Expected 5K performance plan');
    expect(performance.weeks.flatMap((week) => week.workouts)).toHaveLength(36);
    expect(performance.weeks.flatMap((week) => week.workouts).every((workout) => workout.requirement === 'required')).toBe(true);
  });
  it('builds a complete twelve-week 10K calendar without authorizing publication', () => {
    const result = generateEventDistanceCandidate(draft('10k'), assessment);
    expect(result).toMatchObject({ kind: 'plan', goalFamily: '10k', title: '12-week 10K plan' });
    if (!result || result.kind !== 'plan') throw new Error('Expected 10K candidate');
    expect(result.weeks).toHaveLength(12);
    const workouts = result.weeks.flatMap((week) => week.workouts);
    expect(workouts).toHaveLength(36);
    expect(workouts.filter((workout) => workout.requirement === 'required')).toHaveLength(24);
    expect(workouts.filter((workout) => workout.requirement === 'recommended' && workout.role === 'quality')).toHaveLength(12);
    expect(result.weeks.at(-1)?.workouts.some((workout) => workout.target.kind === 'distance_meters' && workout.target.value === 10_000)).toBe(true);
    expect(result.policy.releaseAuthorized).toBe(false);
    expect(result.policy.lifecycle).toBe('under_review');
    expect(validateMultiDistancePolicy(result.policy)).toEqual([]);
  });

  it('builds an eighteen-week marathon calendar with the exact event distance', () => {
    const result = generateEventDistanceCandidate(draft('marathon'), assessment);
    expect(result).toMatchObject({ kind: 'plan', goalFamily: 'marathon', title: '18-week marathon plan' });
    if (!result || result.kind !== 'plan') throw new Error('Expected marathon candidate');
    expect(result.weeks).toHaveLength(18);
    expect(result.weeks.at(-1)?.workouts.some((workout) => workout.target.kind === 'distance_meters' && workout.target.value === 42_195)).toBe(true);
    expect(result.weeks.every((week) => week.workouts.length === 3)).toBe(true);
    expect(result.weeks.flatMap((week) => week.workouts).every((workout) => workout.requirement === 'required')).toBe(true);
    expect(validateMultiDistancePolicy(result.policy)).toEqual([]);
  });

  it('builds a distinct sixteen-week marathon calendar for a fixed event horizon', () => {
    const result = generateEventDistanceCandidate(draft('marathon', { goalDateFixed: true, goalDate: '2027-03-20' }), assessment);
    expect(result).toMatchObject({ kind: 'plan', title: '16-week marathon plan' });
    if (!result || result.kind !== 'plan') throw new Error('Expected sixteen-week marathon candidate');
    expect(result.weeks).toHaveLength(16);
    expect(result.weeks.at(-1)?.workouts.some((workout) => workout.target.kind === 'distance_meters' && workout.target.value === 42_195)).toBe(true);
  });

  it('supports performance objectives and keeps entry evidence requirements explicit', () => {
    const performance = generateEventDistanceCandidate(draft('10k', { trainingObjective: 'improve_performance' }), assessment);
    expect(performance).toMatchObject({ kind: 'plan', goalFamily: '10k' });
    if (!performance || performance.kind !== 'plan') throw new Error('Expected performance plan');
    expect(performance.weeks.flatMap((week) => week.workouts).every((workout) => workout.requirement === 'required')).toBe(true);
    const blocked = generateEventDistanceCandidate({ ...draft('marathon'), weeklyMinutes: '30', longestSessionMinutes: '20', comfortableRunMinutes: '10', trainingDays: [1, 3, 6] }, assessment);
    expect(blocked).toMatchObject({ kind: 'blocked' });
    if (!blocked || blocked.kind !== 'blocked') throw new Error('Expected evidence blocker');
    expect(blocked.reasonCodes).toEqual(expect.arrayContaining(['weekly_running_below_candidate_entry', 'longest_session_below_candidate_entry', 'comfortable_running_below_candidate_entry']));
    expect(blocked.reasonCodes).not.toContain('four_training_days_required');
  });

  it('supports a two-day 10K finish plan and requires three days for performance', () => {
    const finish = generateEventDistanceCandidate(draft('10k', { trainingDays: [1, 6], preferredTrainingFrequency: 2 }), assessment);
    expect(finish).toMatchObject({ kind: 'plan' });
    if (!finish || finish.kind !== 'plan') throw new Error('Expected two-day 10K plan');
    const workouts = finish.weeks.flatMap((week) => week.workouts);
    expect(workouts).toHaveLength(24);
    expect(workouts.every((workout) => workout.requirement === 'required')).toBe(true);
    const blocked = generateEventDistanceCandidate(draft('10k', { trainingObjective: 'improve_performance', trainingDays: [1, 6], preferredTrainingFrequency: 2 }), assessment);
    expect(blocked).toMatchObject({ kind: 'blocked', reasonCodes: expect.arrayContaining(['insufficient_training_days']) });
  });

  it('blocks an unknown objective instead of inventing one', () => {
    expect(generateEventDistanceCandidate(draft('10k', { trainingObjective: 'unknown' }), assessment)).toMatchObject({ kind: 'blocked', reasonCodes: ['training_objective_required'] });
  });


  it('reports the actual return or first-time pathway gap instead of asking for the current-training answer again', () => {
    expect(generateEventDistanceCandidate(draft('10k', { currentTrainingStatus: 'returning_after_break' }), assessment)).toMatchObject({ kind: 'blocked', reasonCodes: ['return_to_running_pathway_not_authored'] });
    expect(generateEventDistanceCandidate(draft('10k', { currentTrainingStatus: 'first_time_runner' }), assessment)).toMatchObject({ kind: 'blocked', reasonCodes: ['foundation_building_pathway_not_authored'] });
    expect(generateEventDistanceCandidate(draft('10k', { currentTrainingStatus: 'unknown' }), assessment)).toMatchObject({ kind: 'blocked', reasonCodes: ['current_training_context_unknown'] });
  });

  it('keeps a health hold ahead of objective and training-context prompts', () => {
    const result = generateEventDistanceCandidate(draft('marathon', { healthConcern: true, trainingObjective: 'unknown', currentTrainingStatus: 'returning_after_break' }), assessment);
    expect(result).toMatchObject({ kind: 'blocked', reasonCodes: ['health_review_required'] });
  });

  it('does not fabricate numerical pace when no recent time-distance pair is saved', () => {
    const result = generateEventDistanceCandidate(draft('10k', { weeklyDistance: '', longestSessionDistance: '' }), assessment);
    if (!result || result.kind !== 'plan') throw new Error('Expected a plan without pace guidance');
    expect(result.weeks.flatMap((week) => week.workouts).flatMap((workout) => workout.steps).every((step) => step.paceRange === undefined)).toBe(true);
  });

  it('keeps identical saved answers deterministic', () => {
    const saved = draft('10k', { weeklyDistance: '25', weeklyDistanceUnit: 'km' });
    expect(generateEventDistanceCandidate(saved, assessment)).toEqual(generateEventDistanceCandidate(saved, assessment));
  });

  it('attaches training pace only from reliable performance evidence', () => {
    const calibrated = generateEventDistanceCandidate(draft('10k', {
      performanceDistanceMeters: '5000', performanceSeconds: '1500', performanceDate: '2026-11-20',
      performanceKind: 'time_trial', performanceEffort: 'hard', performanceQuality: 'reliable',
    }), assessment);
    if (!calibrated || calibrated.kind !== 'plan') throw new Error('Expected calibrated plan');
    expect(calibrated.weeks[0]?.workouts.find((workout) => workout.role === 'easy')?.steps[0]?.paceRange?.label).toBe('easy');

    const goalOnly = generateEventDistanceCandidate(draft('10k', { goalFocus: 'target_time', targetTimeSeconds: '3600' }), assessment);
    if (!goalOnly || goalOnly.kind !== 'plan') throw new Error('Expected goal-pace-only plan');
    const nonEvents = goalOnly.weeks.flatMap((week) => week.workouts).filter((workout) => workout.role !== 'event');
    expect(nonEvents.flatMap((workout) => workout.steps).every((step) => step.paceRange === undefined)).toBe(true);
    const finalEvent = goalOnly.weeks.at(-1)?.workouts.find((workout) => workout.role === 'event');
    expect(finalEvent?.steps[0]?.paceRange?.label).toBe('goal');
  });

  it.each(['5k', '10k', 'marathon'] as const)('attaches estimated onboarding pace to the real %s candidate path', (goal) => {
    const result = generateEventDistanceCandidate(draft(goal, {
      weeklyDistance: goal === '5k' ? '15' : goal === '10k' ? '25' : '35',
      weeklyDistanceUnit: 'km',
    }), assessment);
    if (!result || result.kind !== 'plan') throw new Error(`Expected paced ${goal} plan`);
    const easyOrLong = result.weeks[0]?.workouts.find((workout) => workout.role === 'easy' || workout.role === 'long');
    expect(easyOrLong?.steps[0]?.paceRange?.label).toBe('easy');
  });

  it('uses exact Norwegian structure only outside recovery and taper weeks', () => {
    const result = generateEventDistanceCandidate(draft('10k', { trainingObjective: 'improve_performance' }), assessment);
    if (!result || result.kind !== 'plan') throw new Error('Expected 10K plan');
    const norwegianWeeks = result.weeks.filter((week) => week.workouts.some((workout) => workout.steps.filter((step) => step.kind === 'work').length === 4));
    expect(norwegianWeeks.length).toBeGreaterThan(0);
    expect(norwegianWeeks.every((week) => !week.recoveryWeek && !week.taper)).toBe(true);
  });

  it('records the supplied reviewer metadata without inventing cryptographic proof', () => {
    expect(internalBeginner5kCoachingReview).toMatchObject({ reviewerId: 'coach-reviewer-01', reviewedPolicy: 'torto.5k.beginner@1.0.0', decision: 'approved', cryptographicallyVerified: false });
    expect(internalBeginner5kCoachingReview.contentHash).toBeNull();
    expect(internalBeginner5kCoachingReview.signature).toBeNull();
  });

  it('keeps candidate policy constructors deterministic', () => {
    expect(create10kCandidatePolicy()).toEqual(create10kCandidatePolicy());
    expect(createMarathonCandidatePolicy()).toEqual(createMarathonCandidatePolicy());
  });
});
