import { emptyFitnessAssessmentDraft, type FitnessAssessmentDraft } from '@/domain/assessment/types';
import { missingOnboardingRequirements, targetForOnboardingRequirement } from '@/domain/assessment/onboardingRequirements';
import { activeOnboardingQuestionScreens, initialOnboardingQuestionScreens, onboardingQuestionScreens, partForOnboardingFocus, resolveOnboardingQuestionScreen, trainingProfileQuestionScreens } from '@/features/onboarding/questionFlow';

const base = () => emptyFitnessAssessmentDraft('account-a', 'Asia/Kolkata');
const expectedInitial = ['goal-choice', 'goal-intent', 'goal-dates', 'running-context', 'running-interruption', 'availability-frequency', 'availability-days', 'coach', 'assessment'];

it.each(['5k', '10k', 'half_marathon', 'marathon'] as const)('keeps %s initial setup short and coach selection before review', (goal) => {
  const draft = { ...base(), goal };
  const screens = initialOnboardingQuestionScreens(draft);
  expect(screens.map((screen) => screen.id)).toEqual(expectedInitial);
  expect(screens.every((screen) => screen.questionCount <= 3)).toBe(true);
  for (const requirement of missingOnboardingRequirements(draft)) {
    const target = targetForOnboardingRequirement(requirement);
    const part = partForOnboardingFocus(target.focus);
    expect(screens.find((screen) => screen.id === part && screen.routeStep === target.step)?.requirements).toContain(requirement);
  }
});

it('keeps recent history and capacity optional in Training Profile', () => {
  const draft = { ...base(), goal: '10k' as const, currentTrainingStatus: 'currently_training' as const };
  const initial = onboardingQuestionScreens(draft, 'initial', false);
  const profile = onboardingQuestionScreens(draft, 'training_profile', false);
  expect(initial.some((screen) => screen.id === 'running-history' || screen.id === 'running-capacity' || screen.id === 'running-evidence')).toBe(false);
  for (const id of ['running-history', 'running-capacity', 'performance-details', 'running-effort', 'goal-target']) {
    expect(profile.find((screen) => screen.id === id)?.requirements).toEqual([]);
  }
  expect(profile.some((screen) => screen.id === 'coach')).toBe(false);
});

it('keeps fixed event date and training objective focused routes', () => {
  const draft: FitnessAssessmentDraft = { ...base(), goal: '10k', goalDateFixed: true, goalDate: '' };
  expect(missingOnboardingRequirements(draft)).toContain('goal_date');
  expect(partForOnboardingFocus('goal-date')).toBe('goal-dates');
  expect(partForOnboardingFocus('training-objective')).toBe('goal-intent');
  const screens = activeOnboardingQuestionScreens(draft, false);
  expect(screens.find((screen) => screen.id === 'goal-dates')?.requirements).toEqual(['plan_start_date', 'goal_date']);
  const flexibleScreens = activeOnboardingQuestionScreens({ ...draft, goalDateFixed: false }, false);
  expect(flexibleScreens.find((screen) => screen.id === 'goal-dates')).toMatchObject({
    questionCount: 1,
    requirements: ['plan_start_date'],
  });
  expect(resolveOnboardingQuestionScreen(screens, 'goal', 'goal-intent').id).toBe('goal-intent');
});

it('resolves optional profile sections for Back navigation', () => {
  const screens = trainingProfileQuestionScreens(base(), false);
  for (const screen of screens) expect(resolveOnboardingQuestionScreen(screens, screen.routeStep, screen.id)).toBe(screen);
  expect(resolveOnboardingQuestionScreen(screens, 'goal', 'foundation-settings').id).toBe('goal-target');
});
