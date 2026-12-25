import { emptyFitnessAssessmentDraft } from '@/domain/assessment/types';
import { initialOnboardingQuestionScreens } from '@/features/onboarding/questionFlow';
import { journeyHeader, reviewAnswers } from '@/features/onboarding/journeyPresentation';
import { formatLocalDateOnly, startDateOptions } from '@/features/onboarding/dateOnly';

const initial = emptyFitnessAssessmentDraft('sample', 'Asia/Kolkata');
const steps = initialOnboardingQuestionScreens(initial);

it('connects the goal to the focus question and uses non-race copy for habits', () => {
  const goal = steps.find((s) => s.id === 'goal-choice')!;
  const intent = steps.find((s) => s.id === 'goal-intent')!;
  expect(journeyHeader(goal, initial).action).toBe('This is my goal');
  expect(journeyHeader(intent, { ...initial, goal: 'half_marathon' }).description).toContain('half marathon');
  const habit = { ...initial, goal: 'habit' as const, trainingObjective: 'finish' as const };
  expect(reviewAnswers(habit).objective).toBe('Finish my runs');
  expect(journeyHeader(intent, habit).description).not.toMatch(/race|finish/i);
});

it('distinguishes a weekly preference from actual availability and maps edits to existing steps', () => {
  const { rows } = reviewAnswers({
    ...initial,
    trainingDays: [6, 0, 2],
    preferredTrainingFrequency: 2,
    healthConcern: true,
    interruption: 'none',
  });
  expect(rows.map((r) => r.id)).toEqual(steps.slice(0, -2).map((s) => s.id));
  expect(reviewAnswers({ ...initial, coachId: 'jett' }).rows.at(-1)).toEqual({
    id: 'coach', label: 'Coach', value: 'Jett',
  });
  expect(rows.find((r) => r.id === 'availability-days')?.value).toBe('Mon, Wed, Sun');
  expect(rows.find((r) => r.id === 'availability-frequency')?.value).toBe('2 days');
  expect(rows.find((r) => r.id === 'running-interruption')?.value).toContain('Health concern');
  expect(reviewAnswers(initial).rows.find((r) => r.id === 'availability-frequency')?.value).toBe('No preference');
});

it('keeps both fixed calendar dates visible and hides stale event dates on flexible plans', () => {
  const fixed = { ...initial, planStartDate: '2027-01-01', goalDateFixed: true, goalDate: '2027-04-12' };
  const display = (goalDateFixed: boolean) =>
    reviewAnswers({ ...fixed, goalDateFixed }).rows.find((r) => r.id === 'goal-dates')!.value;
  expect(display(true)).toMatch(/1 Jan 2027.*12 Apr 2027/);
  expect(display(false)).not.toContain('12 Apr');
});

it('keeps shortcuts distinct across a Sunday, a Monday and a year boundary', () => {
  const dates = (d: Date) => startDateOptions(d).map((o) => formatLocalDateOnly(o.date));
  expect(dates(new Date(2026, 11, 27, 23, 59))).toEqual(['2026-12-27', '2026-12-28', '2027-01-03']);
  expect(dates(new Date(2026, 11, 28))).toEqual(['2026-12-28', '2026-12-29', '2027-01-04']);
  expect(dates(new Date(2026, 11, 31))).toEqual(['2026-12-31', '2027-01-01', '2027-01-04']);
});
