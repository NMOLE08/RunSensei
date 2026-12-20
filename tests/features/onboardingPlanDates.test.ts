import { onboardingPlanDateIssue } from '@/features/onboarding/onboardingPlanDates';
import { emptyFitnessAssessmentDraft } from '@/domain/assessment/types';
import { assessFitness } from '@/domain/assessment/assessFitness';
import { generateEventDistanceCandidate } from '@/application/eventDistanceCandidate';

const now = new Date('2026-12-18T12:00:00Z');
const draft = {
  ...emptyFitnessAssessmentDraft('synthetic-account', 'UTC'),
  goal: '5k',
  trainingObjective: 'finish',
  currentTrainingStatus: 'first_time_runner',
  interruption: 'none',
  planStartDate: '2026-12-21',
  goalDate: '2027-05-02',
  goalDateFixed: true,
  trainingDays: [0, 2, 6],
} as const;

it('flags dates before the calendar starts and dates beyond the activation limit', () => {
  expect(onboardingPlanDateIssue({ ...draft, trainingDays: [0, 2, 6], goalDate: '2026-12-20' }, false, now)?.field).toBe('date');
  const distant = { ...draft, trainingDays: [0, 2, 6], goalDate: '2030-01-06' };
  expect(onboardingPlanDateIssue(distant, false, now)?.message).toContain('104 weeks');
  expect(generateEventDistanceCandidate(distant, assessFitness(distant, now.toISOString()))).toMatchObject({
    kind: 'blocked', reasonCodes: ['fixed_event_beyond_planning_horizon'],
  });
});

it('checks weekday placement and the projected lead time before leaving availability', () => {
  expect(onboardingPlanDateIssue({ ...draft, trainingDays: [0, 2, 6] }, true, now)).toBeNull();
  expect(onboardingPlanDateIssue({ ...draft, trainingDays: [0, 2, 6], goalDate: '2027-04-26' }, true, now)?.field).toBe('weekdays');
  expect(onboardingPlanDateIssue({ ...draft, trainingDays: [0, 2, 6], goalDate: '2027-01-10' }, true, now)?.message).toContain('too soon');
  expect(onboardingPlanDateIssue({ ...draft, trainingDays: [0, 2, 6], goalDate: '2027-01-10', goalDateFixed: false }, true, now)).toBeNull();
});
