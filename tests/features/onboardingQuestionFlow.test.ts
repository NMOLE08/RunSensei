import { emptyFitnessAssessmentDraft, type FitnessAssessmentDraft } from '@/domain/assessment/types';
import { missingOnboardingRequirements, targetForOnboardingRequirement } from '@/domain/assessment/onboardingRequirements';
import { activeOnboardingQuestionScreens, initialOnboardingQuestionScreens, onboardingQuestionBodyGroup, onboardingQuestionScreens, partForOnboardingFocus, resolveOnboardingQuestionScreen, supportedFoundationFrequencies, trainingProfileQuestionScreens } from '@/features/onboarding/questionFlow';
import { coachingRolloutDescription } from '@/config/coachingRollout';

describe('question-by-question onboarding flow', () => {
  const draft = () => emptyFitnessAssessmentDraft('account-a', 'Asia/Kolkata');
  const pathways: readonly { name: string; overrides: Partial<FitnessAssessmentDraft>; order: readonly string[] }[] = [
    {
      name: 'beginner 5K',
      overrides: { goal: '5k', first5kExperience: 'none_or_limited', currentTrainingStatus: 'first_time_runner' },
      order: ['goal-choice', 'goal-intent', 'goal-dates', 'first5-check', 'running-interruption', 'availability-frequency', 'availability-days', 'assessment', 'coach'],
    },
    {
      name: 'established 5K',
      overrides: { goal: '5k', first5kExperience: 'substantial', currentTrainingStatus: 'currently_training' },
      order: ['goal-choice', 'goal-intent', 'goal-dates', 'first5-check', 'running-context', 'running-history', 'running-capacity', 'running-interruption', 'availability-frequency', 'availability-days', 'running-evidence', 'assessment', 'coach'],
    },
    ...(['10k', 'half_marathon', 'marathon'] as const).map((goal) => ({
      name: goal,
      overrides: { goal, currentTrainingStatus: 'currently_training' as const },
      order: ['goal-choice', 'goal-intent', 'goal-dates', 'running-context', 'running-history', 'running-capacity', 'running-interruption', 'availability-frequency', 'availability-days', 'running-evidence', 'assessment', 'coach'],
    })),
    {
      name: 'habit',
      overrides: { goal: 'habit', currentTrainingStatus: 'currently_training' },
      order: ['goal-choice', 'goal-intent', 'goal-dates', 'running-context', 'running-history', 'running-capacity', 'running-interruption', 'availability-frequency', 'availability-days', 'assessment', 'coach'],
    },
  ];

  it.each(pathways)('keeps the $name initial screens in pathway order with the coach last', ({ overrides, order }) => {
    const screens = initialOnboardingQuestionScreens({ ...draft(), ...overrides });
    expect(screens.map((screen) => screen.id)).toEqual(order);
    expect(screens.at(-1)?.id).toBe('coach');
    expect(screens.at(-2)?.id).toBe('assessment');
  });

  it.each(pathways)('keeps every required $name field reachable and declared in initial setup', ({ overrides }) => {
    const value = { ...draft(), ...overrides };
    const screens = initialOnboardingQuestionScreens(value);
    for (const requirement of missingOnboardingRequirements(value)) {
      const target = targetForOnboardingRequirement(requirement);
      const part = partForOnboardingFocus(target.focus);
      expect(part).not.toBeNull();
      const matchingScreen = screens.find((screen) => screen.id === part && screen.routeStep === target.step);
      expect(matchingScreen).toBeDefined();
      expect(matchingScreen?.requirements).toContain(requirement);
    }
  });

  it('keeps the conditional fixed event date reachable when it is required', () => {
    const value = { ...draft(), goal: '10k' as const, goalDateFixed: true, goalDate: '' };
    expect(missingOnboardingRequirements(value)).toContain('goal_date');
    const screens = initialOnboardingQuestionScreens(value);
    expect(screens.find((screen) => screen.id === 'goal-dates')?.requirements).toContain('goal_date');
  });

  it('keeps every visible screen to at most three logical questions', () => {
    expect(activeOnboardingQuestionScreens(draft(), true).every((screen) => screen.questionCount <= 3)).toBe(true);
    expect(trainingProfileQuestionScreens(draft(), true).every((screen) => screen.questionCount <= 3)).toBe(true);
  });

  it('places the goal-dependent first-5K check after goal selection', () => {
    const screens = activeOnboardingQuestionScreens(draft(), false);
    expect(screens.findIndex((screen) => screen.id === 'first5-check')).toBeGreaterThan(screens.findIndex((screen) => screen.id === 'goal-choice'));
  });

  it('starts initial setup with the goal and defers optional effort evidence to Training Profile', () => {
    const initial = onboardingQuestionScreens({ ...draft(), currentTrainingStatus: 'currently_training' }, 'initial', false);
    const profile = onboardingQuestionScreens({ ...draft(), currentTrainingStatus: 'currently_training' }, 'training_profile', false);
    expect(initial[0]?.id).toBe('goal-choice');
    expect(initial.some((screen) => screen.id === 'running-effort')).toBe(false);
    expect(profile.some((screen) => screen.id === 'running-effort')).toBe(true);
  });

  it('keeps optional V2 coaching evidence reachable without putting it in initial setup', () => {
    const initial = activeOnboardingQuestionScreens({ ...draft(), goal: '10k', currentTrainingStatus: 'currently_training' }, false);
    const profile = trainingProfileQuestionScreens(draft(), false);
    expect(initial.some((screen) => screen.id === 'running-history')).toBe(true);
    expect(initial.some((screen) => screen.id === 'running-capacity')).toBe(true);
    for (const id of ['goal-target', 'running-profile-context', 'running-profile-capacity', 'running-effort', 'performance-details', 'performance-context']) {
      expect(profile.find((screen) => screen.id === id)).toBeDefined();
      expect(initial.find((screen) => screen.id === id)).toBeUndefined();
    }
  });

  it('keeps every optional Training Profile section ordered for Back navigation', () => {
    const screens = trainingProfileQuestionScreens(draft(), false);
    expect(screens.map((screen) => screen.id)).toEqual([
      'goal-target', 'goal-preferences', 'running-profile-context', 'running-profile-capacity', 'running-effort',
      'performance-details', 'performance-context', 'availability-preferred', 'availability-unavailable',
    ]);
  });

  it('never makes an optional Training Profile answer a completion requirement', () => {
    expect(trainingProfileQuestionScreens(draft(), false).every((screen) => screen.requirements.length === 0)).toBe(true);
    expect(trainingProfileQuestionScreens({ ...draft(), goal: '5k' }, true).every((screen) => screen.requirements.length === 0)).toBe(true);
  });

  it('resolves the exact Training Profile section from a saved part and route', () => {
    const screens = trainingProfileQuestionScreens({ ...draft(), goal: '5k' }, true);
    for (const screen of screens) {
      expect(resolveOnboardingQuestionScreen(screens, screen.routeStep, screen.id)).toBe(screen);
    }
  });

  it('falls back to the first optional section when a saved profile part is no longer available', () => {
    const screens = trainingProfileQuestionScreens(draft(), false);
    expect(resolveOnboardingQuestionScreen(screens, 'goal', 'foundation-settings').id).toBe('goal-target');
    expect(resolveOnboardingQuestionScreen(screens, 'performance', 'performance-context').id).toBe('performance-context');
  });

  it('maps conditional and profile-only screens to their reusable question bodies', () => {
    expect(onboardingQuestionBodyGroup('first5-check')).toBe('running');
    expect(onboardingQuestionBodyGroup('running-profile-context')).toBe('running');
    expect(onboardingQuestionBodyGroup('running-profile-capacity')).toBe('running');
    expect(onboardingQuestionBodyGroup('performance-context')).toBe('performance');
    expect(onboardingQuestionBodyGroup('goal-target')).toBe('goal');
    expect(onboardingQuestionBodyGroup('foundation-settings')).toBe('goal');
    expect(onboardingQuestionBodyGroup('availability-preferred')).toBe('availability');
    expect(onboardingQuestionBodyGroup('availability-unavailable')).toBe('availability');
  });

  it('keeps preferred training frequency before available weekdays and research settings out of initial setup', () => {
    const screens = activeOnboardingQuestionScreens(draft(), true);
    expect(screens.findIndex((screen) => screen.id === 'availability-frequency')).toBeLessThan(screens.findIndex((screen) => screen.id === 'availability-days'));
    expect(screens.find((screen) => screen.id === 'availability-frequency')?.requirements).toEqual([]);
    expect(screens.some((screen) => screen.id === 'foundation-settings')).toBe(false);
    expect(trainingProfileQuestionScreens(draft(), true).some((screen) => screen.id === 'foundation-settings')).toBe(true);
  });

  it('omits first-5K questions for a non-5K goal', () => {
    const screens = activeOnboardingQuestionScreens({ ...draft(), goal: '10k' }, false);
    expect(screens.some((screen) => screen.id === 'first5-check')).toBe(false);
  });

  it('keeps focus links compatible with the broad persisted route', () => {
    expect(partForOnboardingFocus('adult-confirmation')).toBe('first5-check');
    const screens = activeOnboardingQuestionScreens(draft(), false);
    expect(resolveOnboardingQuestionScreen(screens, 'running', 'first5-check').id).toBe('first5-check');
  });

  it('falls back safely when a stale part does not belong to its route', () => {
    const screens = activeOnboardingQuestionScreens(draft(), false);
    expect(resolveOnboardingQuestionScreen(screens, 'goal', 'availability-days').id).toBe('goal-choice');
  });

  it('keeps the existing supported foundation frequencies in optional profile settings', () => {
    const screens = trainingProfileQuestionScreens(draft(), true);
    expect(supportedFoundationFrequencies).toEqual([2, 3]);
    expect(screens.some((screen) => screen.id === 'foundation-settings')).toBe(true);
  });

  it('moves longest-workout preference to Training Profile without requiring it', () => {
    const initial = activeOnboardingQuestionScreens(draft(), true);
    const profile = trainingProfileQuestionScreens(draft(), true);
    expect(initial.some((screen) => screen.id === 'availability-preferred')).toBe(false);
    expect(profile.find((screen) => screen.id === 'availability-preferred')?.requirements).toEqual([]);
  });

  it('does not invent a frequency question when the research feature is disabled', () => {
    expect(trainingProfileQuestionScreens(draft(), false).some((screen) => screen.id === 'foundation-settings')).toBe(false);
  });

  it('keeps distance goals selectable without outdated research or rollout messages', () => {
    for (const goal of ['5k', '10k', 'half_marathon', 'marathon'] as const) {
      const selected = { ...draft(), goal };
      expect(activeOnboardingQuestionScreens(selected, false).some((screen) => screen.id === 'goal-choice')).toBe(true);
      expect(coachingRolloutDescription(goal)).toMatch(/find a suitable .* plan/);
      expect(coachingRolloutDescription(goal)).not.toMatch(/research|draft|pilot|planned|activat/i);
    }
  });

  it('makes current-capacity confirmation reachable for every event-distance goal that requires it', () => {
    for (const goal of ['10k', 'half_marathon', 'marathon'] as const) {
      const screens = activeOnboardingQuestionScreens({ ...draft(), goal, currentTrainingStatus: 'currently_training' }, false);
      expect(screens.find((screen) => screen.id === 'running-evidence')?.requirements).toEqual(['current_capacity_confirmation']);
    }
    const established5k = activeOnboardingQuestionScreens({ ...draft(), goal: '5k', first5kExperience: 'substantial', currentTrainingStatus: 'currently_training' }, false);
    expect(established5k.some((screen) => screen.id === 'running-evidence')).toBe(true);
  });

  it('keeps current-capacity confirmation away from runners who are not currently training', () => {
    for (const goal of ['10k', 'half_marathon', 'marathon'] as const) {
      const screens = activeOnboardingQuestionScreens({ ...draft(), goal, currentTrainingStatus: 'returning_after_break' }, false);
      expect(screens.some((screen) => screen.id === 'running-evidence')).toBe(false);
    }
    const beginner5k = activeOnboardingQuestionScreens({ ...draft(), goal: '5k', first5kExperience: 'none_or_limited', currentTrainingStatus: 'currently_training' }, false);
    expect(beginner5k.some((screen) => screen.id === 'running-evidence')).toBe(false);
  });

  it('routes the training-objective focus to the objective question', () => {
    expect(partForOnboardingFocus('training-objective')).toBe('goal-intent');
    const screens = activeOnboardingQuestionScreens({ ...draft(), goal: '10k' }, false);
    expect(resolveOnboardingQuestionScreen(screens, 'goal', 'goal-intent').id).toBe('goal-intent');
  });

  it('keeps coach as the final initial screen and excludes it from Training Profile', () => {
    const initial = activeOnboardingQuestionScreens(draft(), false);
    const profile = trainingProfileQuestionScreens(draft(), false);
    expect(initial.at(-1)?.id).toBe('coach');
    expect(profile.some((screen) => screen.id === 'coach')).toBe(false);
  });

  it('skips established-running evidence for a true beginner 5K but restores it for an established 5K', () => {
    const beginner = activeOnboardingQuestionScreens({ ...draft(), first5kExperience: 'none_or_limited' }, false);
    const established = activeOnboardingQuestionScreens({ ...draft(), first5kExperience: 'substantial' }, false);
    const unresolved = activeOnboardingQuestionScreens({ ...draft(), first5kExperience: 'unknown' }, false);
    expect(beginner.some((screen) => screen.id === 'running-context' || screen.id === 'running-history' || screen.id === 'running-capacity')).toBe(false);
    expect(established.some((screen) => screen.id === 'running-history')).toBe(true);
    expect(established.some((screen) => screen.id === 'running-capacity')).toBe(true);
    expect(unresolved.some((screen) => screen.id === 'running-history')).toBe(true);
  });

  it('puts established evidence directly after a substantial first-5K answer and interruption after a beginner answer', () => {
    const beginner = initialOnboardingQuestionScreens({ ...draft(), goal: '5k', first5kExperience: 'none_or_limited' });
    const established = initialOnboardingQuestionScreens({ ...draft(), goal: '5k', first5kExperience: 'substantial' });
    const beginnerFirst5 = beginner.findIndex((screen) => screen.id === 'first5-check');
    const establishedFirst5 = established.findIndex((screen) => screen.id === 'first5-check');
    expect(beginner[beginnerFirst5 + 1]?.id).toBe('running-interruption');
    expect(established[establishedFirst5 + 1]?.id).toBe('running-context');
  });
});
