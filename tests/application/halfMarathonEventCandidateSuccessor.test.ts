import { generateCurrentHalfMarathonEventCandidate, type HalfMarathonEventCandidateResult } from '@/application/halfMarathonEventCandidate';
import { isStoredPreparedPlanPayload } from '@/application/preparedPlanCandidate';
import { assessFitness } from '@/domain/assessment/assessFitness';
import { emptyFitnessAssessmentDraft, type FitnessAssessmentDraft } from '@/domain/assessment/types';
import type { CurrentAccountPlanFacts } from '@/application/planFacts';
import {
  createCurrentHalfMarathonDraftPolicy,
  createHalfMarathonDraftPolicy,
  simulateCurrentHalfMarathonDraft,
  simulateHalfMarathonDraft,
  validateCurrentHalfMarathonPolicy,
  validateParameterizedHalfMarathonPolicy,
  type HalfMarathonCandidateInput,
  type HalfMarathonSuccessorBand,
} from '@/domain/planning/halfMarathonDraft';
import { validateMultiDistancePolicy } from '@/domain/planning/multiDistancePolicy';
import { weekday } from '@/domain/calendar/operations';

const EVALUATION_DATE = '2027-01-01';

function facts(overrides: Partial<FitnessAssessmentDraft> = {}): CurrentAccountPlanFacts {
  const draft: FitnessAssessmentDraft = {
    ...emptyFitnessAssessmentDraft('account-successor', 'Asia/Calcutta'),
    goal: 'half_marathon',
    goalFocus: 'finish',
    trainingObjective: 'finish',
    planStartDate: '2027-01-04',
    trainingDays: [1, 3, 6],
    minuteLimits: { 1: '75', 3: '75', 6: '100' },
    minuteLimitConfirmedDays: [1, 3, 6],
    interruption: 'none',
    weeklyMinutes: '110',
    weeklyEvidenceConfirmedAt: '2026-12-30',
    currentCapabilityConfirmedAt: '2026-12-30',
    currentTrainingStatus: 'currently_training',
    lastRunningDate: '2026-12-30',
    interruptionReason: 'schedule_or_travel',
    longestSessionMinutes: '45',
    longestSessionDate: '2026-12-30',
    comfortableRunMinutes: '40',
    ...overrides,
  };
  return { ownerId: 'account-successor', draft, assessment: assessFitness(draft, '2027-01-01T00:00:00.000Z'), activeSnapshot: null, pathwayIntent: null };
}

function generate(factsValue: CurrentAccountPlanFacts): Extract<HalfMarathonEventCandidateResult, { kind: 'candidate' }> {
  const result = generateCurrentHalfMarathonEventCandidate(factsValue, EVALUATION_DATE);
  if (result.kind !== 'candidate') throw new Error(`Expected a successor candidate, got blocked: ${result.reasonCodes.join(',')}`);
  return result;
}

function legacyInput(): HalfMarathonCandidateInput {
  return {
    ownerId: 'account-successor',
    weeklyMinutes: 110,
    longestSessionMinutes: 45,
    comfortableRunMinutes: 40,
    weeklyEvidenceObservedAt: '2026-12-30',
    longestSessionDate: '2026-12-30',
    interruption: 'none',
    healthConcern: false,
    availableDays: [
      { weekday: 1, maxMinutes: 75, confirmedByRunner: true },
      { weekday: 3, maxMinutes: 75, confirmedByRunner: true },
      { weekday: 6, maxMinutes: 100, confirmedByRunner: true },
    ],
    unavailableDates: [],
    preferredLongRunDay: 6,
    startDate: '2027-01-04',
    fixedGoalDate: null,
    asOfDate: EVALUATION_DATE,
  };
}

describe('dynamic half-marathon event generation', () => {
  it('produces a draft calendar with full event distance and dynamic week count', () => {
    const { simulation } = generate(facts());
    expect(simulation.researchOnly).toBe(true);
    expect(simulation.productionEligible).toBe(false);
    expect(simulation.policy.version).toBe('4.2.0-draft');
    expect(simulation.validation).toEqual({ valid: true, issues: [] });
    expect(simulation.weeks.length).toBeGreaterThan(16);
    expect(simulation.weeks.at(-1)?.workouts.find((workout) => workout.role === 'event')?.target).toEqual({ kind: 'distance_meters', value: 21_097.5 });
    expect(simulation.weeks[0].workouts.filter((workout) => workout.requirement === 'required')).toHaveLength(2);
    expect(simulation.weeks[0].workouts.find((workout) => workout.role === 'long')?.target).toEqual({ kind: 'duration_seconds', value: 42 * 60 });
  });

  it('opens a 60/200-minute runner at 75 minutes instead of repeating their longest session', () => {
    const { simulation } = generate(facts({ comfortableRunMinutes: '60', longestSessionMinutes: '200' }));
    expect(simulation.weeks[0].workouts.find((workout) => workout.role === 'long')?.target).toEqual({ kind: 'duration_seconds', value: 75 * 60 });
    expect(simulation.weeks[0].workouts.some((workout) => workout.role === 'easy')).toBe(true);
  });

  it('keeps easy and long runs for a first-time runner without inventing pace', () => {
    const { simulation } = generate(facts({ currentTrainingStatus: 'first_time_runner', weeklyMinutes: '', longestSessionMinutes: '', comfortableRunMinutes: '', currentCapabilityConfirmedAt: '', trainingDays: [3, 6], preferredTrainingFrequency: 2 }));
    expect(simulation.band).toBe('successor_finish_2_day' satisfies HalfMarathonSuccessorBand);
    expect(simulation.weeks).toHaveLength(40);
    expect(simulation.weeks[0].workouts.map((workout) => workout.role).sort()).toEqual(['easy', 'long']);
    expect(simulation.weeks[0].workouts.find((workout) => workout.role === 'long')?.target).toEqual({ kind: 'duration_seconds', value: 1200 });
    expect(simulation.weeks[0].workouts.flatMap((workout) => workout.steps).every((step) => step.paceRange === undefined)).toBe(true);
    expect(isStoredPreparedPlanPayload({ kind: 'half_marathon', simulation })).toBe(true);
  });

  it('starts returning runners from run/walk when old history is unconfirmed', () => {
    const { simulation } = generate(facts({ currentTrainingStatus: 'returning_after_break', currentCapabilityConfirmedAt: '', interruption: 'over_four_weeks' }));
    expect(simulation.weeks[0].workouts.find((workout) => workout.role === 'long')?.target).toEqual({ kind: 'duration_seconds', value: 1200 });
  });

  it('keeps performance distinct with easy, quality and long runs', () => {
    const { simulation } = generate(facts({ trainingObjective: 'improve_performance', trainingDays: [1, 3, 6], preferredTrainingFrequency: 3 }));
    expect(simulation.band).toBe('successor_performance_3_day' satisfies HalfMarathonSuccessorBand);
    expect(simulation.weeks[0].workouts.map((workout) => workout.role).sort()).toEqual(['easy', 'long', 'quality']);
    expect(isStoredPreparedPlanPayload({ kind: 'half_marathon', simulation })).toBe(true);
  });

  it('blocks health concerns and fixed dates shorter than projected preparation', () => {
    expect(generateCurrentHalfMarathonEventCandidate(facts({ healthConcern: true }), EVALUATION_DATE)).toMatchObject({ kind: 'blocked', reasonCodes: ['health_review_required'] });
    expect(generateCurrentHalfMarathonEventCandidate(facts({ goalDateFixed: true, goalDate: '2027-01-20' }), EVALUATION_DATE)).toMatchObject({ kind: 'blocked', reasonCodes: expect.arrayContaining(['insufficient_lead_time']) });
  });
});

describe('legacy ten-week half-marathon functions remain valid', () => {
  it('keeps simulateCurrentHalfMarathonDraft as a ten-week research simulation', () => {
    const result = simulateCurrentHalfMarathonDraft(legacyInput());
    expect(result.kind).toBe('simulation');
    if (result.kind !== 'simulation') throw new Error('Expected legacy simulation');
    expect(result.weeks).toHaveLength(10);
    expect(result.researchOnly).toBe(true);
    expect(result.productionEligible).toBe(false);
    expect(result.band === 'foundation_3_day' || result.band === 'established_4_day').toBe(true);
    expect(result.validation.valid).toBe(true);
  });

  it('keeps simulateHalfMarathonDraft (v0.2) as a ten-week research simulation', () => {
    const result = simulateHalfMarathonDraft(legacyInput());
    expect(result.kind).toBe('simulation');
    if (result.kind !== 'simulation') throw new Error('Expected legacy simulation');
    expect(result.weeks).toHaveLength(10);
    expect(result.validation.valid).toBe(true);
  });

  it('keeps ten-week policy constructors valid and draft-only', () => {
    for (const policy of [createHalfMarathonDraftPolicy('foundation_3_day'), createHalfMarathonDraftPolicy('established_4_day'), createCurrentHalfMarathonDraftPolicy('foundation_3_day'), createCurrentHalfMarathonDraftPolicy('established_4_day')]) {
      expect(policy.weeks).toHaveLength(10);
      expect(policy.lifecycle).toBe('draft');
      expect(policy.releaseAuthorized).toBe(false);
      expect(validateMultiDistancePolicy(policy)).toEqual([]);
    }
    expect(validateParameterizedHalfMarathonPolicy()).toEqual([]);
    expect(validateCurrentHalfMarathonPolicy()).toEqual([]);
  });
});
