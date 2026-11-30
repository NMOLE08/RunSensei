import { generateCurrentHalfMarathonEventCandidate, type HalfMarathonEventCandidateResult } from '@/application/halfMarathonEventCandidate';
import { isStoredPreparedPlanPayload } from '@/application/preparedPlanCandidate';
import { assessFitness } from '@/domain/assessment/assessFitness';
import { emptyFitnessAssessmentDraft, type FitnessAssessmentDraft } from '@/domain/assessment/types';
import type { CurrentAccountPlanFacts } from '@/application/planFacts';
import {
  simulateCurrentHalfMarathonDraft,
  simulateHalfMarathonDraft,
  type HalfMarathonCandidateInput,
} from '@/domain/planning/halfMarathonDraft';

const EVALUATION_DATE = '2027-01-01';
const OWNER = 'half-marathon-successor-test';

function facts(overrides: Partial<FitnessAssessmentDraft> = {}): CurrentAccountPlanFacts {
  const draft: FitnessAssessmentDraft = {
    ...emptyFitnessAssessmentDraft(OWNER, 'Asia/Calcutta'),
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
  return { ownerId: OWNER, draft, assessment: assessFitness(draft, '2027-01-01T00:00:00.000Z'), activeSnapshot: null, pathwayIntent: null };
}

function generate(factsValue: CurrentAccountPlanFacts): Extract<HalfMarathonEventCandidateResult, { kind: 'candidate' }> {
  const result = generateCurrentHalfMarathonEventCandidate(factsValue, EVALUATION_DATE);
  if (result.kind !== 'candidate') throw new Error(`Expected successor candidate, got blocked: ${result.reasonCodes.join(',')}`);
  return result;
}

describe('half-marathon successor simulation integration', () => {
  describe('14- and 16-week successor duration', () => {
    it('produces a sixteen-week successor when no fixed event date is set', () => {
      const { simulation } = generate(facts());
      expect(simulation.weeks).toHaveLength(16);
      expect(simulation.diagnostics.input.preparationWeeks).toBe(16);
      expect(simulation.policy.version).toBe('2.0.0-draft');
    });

    it('produces a fourteen-week successor for a compatible fixed event date', () => {
      const { simulation } = generate(facts({
        goalDateFixed: true,
        goalDate: '2027-04-08',
        trainingDays: [1, 3],
        preferredTrainingFrequency: 2,
        minuteLimits: { 1: '75', 3: '75' },
        minuteLimitConfirmedDays: [1, 3],
      }));
      expect(simulation.weeks).toHaveLength(14);
      expect(simulation.diagnostics.input.preparationWeeks).toBe(14);
      expect(simulation.diagnostics.input.fixedGoalDate).toBe('2027-04-08');
      const finalWeek = simulation.weeks.at(-1)!;
      const event = finalWeek.workouts.find((workout) => workout.role === 'event');
      expect(event?.target).toEqual({ kind: 'distance_meters', value: 21_097.5 });
      expect(event?.date).toBe('2027-04-08');
    });
  });

  describe('finish with two required days and recommended third', () => {
    it('supports two required finish sessions per week', () => {
      const { simulation } = generate(facts({
        trainingDays: [1, 3],
        minuteLimits: { 1: '75', 3: '75' },
        minuteLimitConfirmedDays: [1, 3],
        preferredTrainingFrequency: 2,
      }));
      expect(simulation.band).toBe('successor_finish_2_day');
      for (const week of simulation.weeks) {
        expect(week.workouts).toHaveLength(2);
        expect(week.workouts.every((workout) => (workout.requirement ?? 'required') === 'required')).toBe(true);
      }
    });

    it('adds a recommended third session when requested and keeps two required', () => {
      const { simulation } = generate(facts({
        trainingDays: [1, 3, 6],
        preferredTrainingFrequency: 3,
        minuteLimits: { 1: '75', 3: '75', 6: '100' },
        minuteLimitConfirmedDays: [1, 3, 6],
      }));
      expect(simulation.band).toBe('successor_finish_3_day');
      for (const week of simulation.weeks) {
        expect(week.workouts).toHaveLength(3);
        expect(week.workouts.filter((workout) => (workout.requirement ?? 'required') === 'required')).toHaveLength(2);
        expect(week.workouts.filter((workout) => workout.requirement === 'recommended')).toHaveLength(1);
      }
    });
  });

  describe('improve_performance', () => {
    it('makes all three sessions required and never adds a recommended extra', () => {
      const { simulation } = generate(facts({ trainingObjective: 'improve_performance', preferredTrainingFrequency: 3 }));
      expect(simulation.band).toBe('successor_performance_3_day');
      const workouts = simulation.weeks.flatMap((week) => week.workouts);
      expect(simulation.weeks.every((week) => week.workouts.length === 3)).toBe(true);
      expect(workouts.every((workout) => (workout.requirement ?? 'required') === 'required')).toBe(true);
      expect(workouts.some((workout) => workout.requirement === 'recommended')).toBe(false);
      // easy + quality + long structure
      expect(simulation.weeks[0]!.workouts.map((workout) => workout.role).sort()).toEqual(['easy', 'long', 'quality']);
    });
  });

  describe('pace evidence', () => {
    it('derives calibrated pace ranges from reliable recent hard effort evidence', () => {
      const { simulation } = generate(facts({
        trainingObjective: 'improve_performance',
        preferredTrainingFrequency: 3,
        performanceDistanceMeters: '5000',
        performanceSeconds: '1500',
        performanceDate: '2026-12-20',
        performanceKind: 'time_trial',
        performanceEffort: 'hard',
        performanceQuality: 'reliable',
      }));
      const firstWeek = simulation.weeks[0]!;
      const easy = firstWeek.workouts.find((workout) => workout.role === 'easy');
      const quality = firstWeek.workouts.find((workout) => workout.role === 'quality');
      const long = firstWeek.workouts.find((workout) => workout.role === 'long');
      // easy/long attach the calibrated easy range; quality attaches steady or threshold.
      expect(easy?.steps.some((step) => step.paceRange !== undefined)).toBe(true);
      expect(long?.steps.some((step) => step.paceRange !== undefined)).toBe(true);
      expect(quality?.steps.some((step) => step.paceRange !== undefined)).toBe(true);
    });

    it('keeps workouts effort-only when no reliable performance evidence exists', () => {
      const { simulation } = generate(facts());
      const firstWeek = simulation.weeks[0]!;
      for (const workout of firstWeek.workouts) {
        for (const step of workout.steps) {
          expect(step.paceRange).toBeUndefined();
        }
      }
    });
  });

  describe('research-only release gating', () => {
    it('is never release-authorized or production-eligible', () => {
      const { simulation } = generate(facts({ trainingObjective: 'improve_performance', preferredTrainingFrequency: 3 }));
      expect(simulation.researchOnly).toBe(true);
      expect(simulation.productionEligible).toBe(false);
      expect(simulation.policy.reviewStatus).toBe('draft');
      expect(simulation.validation.valid).toBe(true);
      expect(JSON.stringify(simulation)).not.toContain('"releaseAuthorized":true');
      expect(JSON.stringify(simulation)).not.toContain('"productionEligible":true');
    });
  });

  describe('persisted validation: new bands plus legacy bands', () => {
    it('accepts successor bands, retains legacy ten-week bands, rejects unknown bands', () => {
      const { simulation } = generate(facts({ trainingObjective: 'improve_performance', preferredTrainingFrequency: 3 }));
      expect(isStoredPreparedPlanPayload({ kind: 'half_marathon', simulation })).toBe(true);
      for (const band of ['successor_finish_2_day', 'successor_finish_3_day', 'successor_performance_3_day'] as const) {
        expect(isStoredPreparedPlanPayload({ kind: 'half_marathon', simulation: { ...simulation, band } })).toBe(true);
      }
      // legacy ten-week bands remain valid
      for (const band of ['foundation_3_day', 'established_4_day'] as const) {
        expect(isStoredPreparedPlanPayload({ kind: 'half_marathon', simulation: { ...simulation, band } })).toBe(true);
      }
      expect(isStoredPreparedPlanPayload({ kind: 'half_marathon', simulation: { ...simulation, band: 'unknown_band' } })).toBe(false);
    });

    it('keeps legacy stored ten-week simulations valid', () => {
      const legacyInput: HalfMarathonCandidateInput = {
        ownerId: OWNER,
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
      for (const legacy of [simulateHalfMarathonDraft(legacyInput), simulateCurrentHalfMarathonDraft(legacyInput)]) {
        if (legacy.kind !== 'simulation') throw new Error('Expected legacy simulation');
        expect(legacy.weeks).toHaveLength(10);
        expect(isStoredPreparedPlanPayload({ kind: 'half_marathon', simulation: legacy })).toBe(true);
      }
    });
  });
});
