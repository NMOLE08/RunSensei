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

describe('half-marathon event successor generation', () => {
  it('produces a release-blocked research-only successor with two required finish sessions per week', () => {
    const { simulation } = generate(facts());
    expect(simulation.kind).toBe('simulation');
    expect(simulation.researchOnly).toBe(true);
    expect(simulation.productionEligible).toBe(false);
    expect(simulation.policy.reviewStatus).toBe('draft');
    // Integrated buildEventDistanceSuccessorPolicy output.
    expect(simulation.policy.id).toBe('runsensei.event_distance_successor.half_marathon');
    expect(simulation.policy.version).toBe('2.0.0-draft');
    expect(simulation.validation.valid).toBe(true);
    expect(simulation.validation.issues).toEqual([]);
    // Two-day finish week when no third session is scheduled.
    const week = simulation.weeks[0]!;
    expect(week.workouts.filter((workout) => workout.requirement === 'required' || workout.requirement === undefined)).toHaveLength(2);
    expect(week.workouts.map((workout) => workout.role).sort()).toEqual(['easy', 'long']);
  });

  it('supports finish two required sessions plus an optional recommended third session', () => {
    const { simulation } = generate(facts({ trainingDays: [1, 3, 6], preferredTrainingFrequency: 3, minuteLimits: { 1: '75', 3: '75', 6: '100' }, minuteLimitConfirmedDays: [1, 3, 6] }));
    expect(simulation.band).toBe('successor_finish_3_day' satisfies HalfMarathonSuccessorBand);
    const workouts = simulation.weeks.flatMap((week) => week.workouts);
    const perWeek = simulation.weeks[0]!.workouts;
    expect(perWeek).toHaveLength(3);
    // Two required + one recommended; recommended is never counted as required.
    expect(perWeek.filter((workout) => (workout.requirement ?? 'required') === 'required')).toHaveLength(2);
    expect(perWeek.filter((workout) => workout.requirement === 'recommended')).toHaveLength(1);
    expect(perWeek.find((workout) => workout.requirement === 'recommended')?.role).toBe('quality');
    expect(workouts.length).toBe(simulation.weeks.length * 3);
  });

  it('supports an explicit finish two-day successor band', () => {
    const { simulation } = generate(facts({ trainingDays: [1, 3], minuteLimits: { 1: '75', 3: '75' }, minuteLimitConfirmedDays: [1, 3], preferredTrainingFrequency: 2 }));
    expect(simulation.band).toBe('successor_finish_2_day' satisfies HalfMarathonSuccessorBand);
    expect(simulation.weeks.every((week) => week.workouts.length === 2)).toBe(true);
    expect(simulation.weeks.flatMap((week) => week.workouts).every((workout) => (workout.requirement ?? 'required') === 'required')).toBe(true);
  });

  it('supports improve_performance with three required sessions and never a recommended extra', () => {
    const { simulation } = generate(facts({ trainingObjective: 'improve_performance', preferredTrainingFrequency: 3 }));
    expect(simulation.band).toBe('successor_performance_3_day' satisfies HalfMarathonSuccessorBand);
    expect(simulation.weeks.every((week) => week.workouts.length === 3)).toBe(true);
    const workouts = simulation.weeks.flatMap((week) => week.workouts);
    expect(workouts.every((workout) => (workout.requirement ?? 'required') === 'required')).toBe(true);
    expect(workouts.some((workout) => workout.requirement === 'recommended')).toBe(false);
    expect(simulation.weeks[0]!.workouts.map((workout) => workout.role).sort()).toEqual(['easy', 'long', 'quality']);
  });

  it('requires an explicit supported objective', () => {
    const result = generateCurrentHalfMarathonEventCandidate(facts({ trainingObjective: 'unknown' }), EVALUATION_DATE);
    expect(result).toMatchObject({ kind: 'blocked', reasonCodes: ['training_objective_required'] });
  });

  it('reports health, return and unknown-context gaps before missing optional goal intent or history', () => {
    expect(generateCurrentHalfMarathonEventCandidate(facts({ healthConcern: true, trainingObjective: 'unknown' }), EVALUATION_DATE)).toMatchObject({ kind: 'blocked', reasonCodes: ['health_review_required'] });
    expect(generateCurrentHalfMarathonEventCandidate(facts({ currentTrainingStatus: 'returning_after_break', trainingObjective: 'unknown', weeklyMinutes: '', longestSessionMinutes: '', comfortableRunMinutes: '' }), EVALUATION_DATE)).toMatchObject({ kind: 'blocked', reasonCodes: ['return_to_running_pathway_not_authored'] });
    expect(generateCurrentHalfMarathonEventCandidate(facts({ currentTrainingStatus: 'first_time_runner', trainingObjective: 'unknown', weeklyMinutes: '', longestSessionMinutes: '', comfortableRunMinutes: '' }), EVALUATION_DATE)).toMatchObject({ kind: 'blocked', reasonCodes: ['foundation_building_pathway_not_authored'] });
    expect(generateCurrentHalfMarathonEventCandidate(facts({ currentTrainingStatus: 'unknown', trainingObjective: 'unknown', weeklyMinutes: '', longestSessionMinutes: '', comfortableRunMinutes: '' }), EVALUATION_DATE)).toMatchObject({ kind: 'blocked', reasonCodes: ['current_training_context_unknown'] });
  });

  it('selects sixteen weeks by default and fourteen weeks for a compatible fixed event date', () => {
    const sixteen = generate(facts()).simulation;
    expect(sixteen.weeks).toHaveLength(16);
    expect(sixteen.diagnostics.input.preparationWeeks).toBe(16);

    const fourteenFacts = facts({ goalDateFixed: true, goalDate: '2027-04-08', trainingDays: [1, 3], preferredTrainingFrequency: 2, minuteLimits: { 1: '75', 3: '75' }, minuteLimitConfirmedDays: [1, 3] });
    const fourteen = generateCurrentHalfMarathonEventCandidate(fourteenFacts, EVALUATION_DATE);
    if (fourteen.kind !== 'candidate') throw new Error(`Expected fourteen-week candidate, got blocked: ${fourteen.reasonCodes.join(',')}`);
    expect(fourteen.simulation.weeks).toHaveLength(14);
    expect(fourteen.simulation.diagnostics.input.preparationWeeks).toBe(14);
  });

  it('schedules every week through schedulePolicyWeek with a half-marathon event in the final week', () => {
    const { simulation } = generate(facts());
    const finalWeek = simulation.weeks.at(-1)!;
    expect(finalWeek.taper).toBe(true);
    const event = finalWeek.workouts.find((workout) => workout.role === 'event');
    expect(event?.target).toEqual({ kind: 'distance_meters', value: 21_097.5 });
    expect(event?.policyReferences).toEqual(['runsensei.event_distance_successor.half_marathon@2.0.0-draft']);
    // schedulePolicyWeek assigned dates on selected available weekdays only.
    const availableWeekdays = new Set([1, 3, 6]);
    for (const workout of simulation.weeks.flatMap((week) => week.workouts)) {
      expect(availableWeekdays.has(weekday(workout.date))).toBe(true);
    }
  });

  it('stays research-only and release-blocked', () => {
    const { simulation } = generate(facts({ trainingObjective: 'improve_performance', preferredTrainingFrequency: 3 }));
    expect(simulation.researchOnly).toBe(true);
    expect(simulation.productionEligible).toBe(false);
    expect(JSON.stringify(simulation)).not.toContain('"releaseAuthorized":true');
    expect(JSON.stringify(simulation)).not.toContain('"productionEligible":true');
    expect(JSON.stringify(simulation)).not.toContain('"publicationAuthorized":true');
  });

  it('retains stored validation for the successor bands and legacy bands', () => {
    const { simulation } = generate(facts({ trainingObjective: 'improve_performance', preferredTrainingFrequency: 3 }));
    expect(isStoredPreparedPlanPayload({ kind: 'half_marathon', simulation })).toBe(true);

    const legacy = simulateCurrentHalfMarathonDraft(legacyInput());
    if (legacy.kind !== 'simulation') throw new Error('Expected legacy simulation');
    expect(isStoredPreparedPlanPayload({ kind: 'half_marathon', simulation: legacy })).toBe(true);

    const bands: HalfMarathonSuccessorBand[] = ['successor_finish_2_day', 'successor_finish_3_day', 'successor_performance_3_day'];
    for (const band of bands) {
      expect(isStoredPreparedPlanPayload({ kind: 'half_marathon', simulation: { ...simulation, band } })).toBe(true);
    }
    expect(isStoredPreparedPlanPayload({ kind: 'half_marathon', simulation: { ...simulation, band: 'not_a_band' } })).toBe(false);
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
