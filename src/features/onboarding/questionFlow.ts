import { hasPerformanceDetails } from './trainingProfileValidation';
import type { FitnessAssessmentDraft } from '@/domain/assessment/types';
import { requiresCurrentCapacityConfirmation, requiresEstablishedRunningEvidence, type OnboardingRequirement, type OnboardingStep } from '@/domain/assessment/onboardingRequirements';

export type OnboardingQuestionPart =
  | 'running-history' | 'running-capacity' | 'running-context' | 'running-profile-context' | 'running-profile-capacity' | 'running-effort' | 'running-evidence' | 'running-interruption'
  | 'performance-details' | 'performance-context'
  | 'goal-choice' | 'first5-check' | 'goal-intent' | 'goal-target' | 'goal-dates' | 'goal-preferences' | 'foundation-settings'
  | 'availability-frequency' | 'availability-days' | 'availability-preferred' | 'availability-unavailable'
  | 'assessment' | 'coach';

export type OnboardingFlowMode = 'initial' | 'training_profile';

export type OnboardingQuestionScreen = Readonly<{
  id: OnboardingQuestionPart;
  routeStep: OnboardingStep;
  title: string;
  description: string;
  questionCount: 1 | 2 | 3;
  requirements: readonly OnboardingRequirement[];
}>;

/** The only weekly-frequency choices represented by the existing research-foundation contract. */
export const supportedFoundationFrequencies = [2, 3] as const;

const screen = (id: OnboardingQuestionPart, routeStep: OnboardingStep, title: string, description: string, questionCount: 1 | 2 | 3, requirements: readonly OnboardingRequirement[] = []): OnboardingQuestionScreen => ({ id, routeStep, title, description, questionCount, requirements });

/** UI-only sequencing. It deliberately does not alter the broad persisted route contract. */
export function initialOnboardingQuestionScreens(draft: FitnessAssessmentDraft): readonly OnboardingQuestionScreen[] {
  const screens: OnboardingQuestionScreen[] = [
    screen('goal-choice', 'goal', 'What’s your goal?', 'Pick one for now. You can change it later.', 1, ['goal']),
    screen('goal-intent', 'goal', 'What would make you proud?', 'Choose what matters most to you.', 1, ['training_objective']),
    screen('goal-dates', 'goal', 'When will you start?', 'Pick a day that feels possible, even in a busy week.', draft.goalDateFixed ? 2 : 1, draft.goalDateFixed ? ['plan_start_date', 'goal_date'] : ['plan_start_date']),
  ];
  screens.push(screen('running-context', 'running', 'Where are you starting?', 'Your first run and your first run back both count.', 3, ['current_training_context']));
  if (requiresEstablishedRunningEvidence(draft)) {
    screens.push(
      screen('running-context', 'running', 'Where are you starting?', 'Your first run and your first run back both count.', 3, ['current_training_context']),
      screen('running-history', 'running', 'A week in your shoes', 'Think about a typical week of running. Distance and time help us estimate your pace.', 3, ['recent_weekly_running', 'weekly_running_minutes', 'weekly_running_distance']),
      screen('running-capacity', 'running', 'What feels comfortable?', 'Think about a run you could repeat today, at your own pace.', 3, ['longest_session_minutes', 'longest_session_date', 'comfortable_running_minutes']),
    );
  }
  screens.push(
    screen('running-interruption', 'running', 'Have you taken a break?', 'Time away is part of running. Tell us what’s changed recently.', 2, ['recent_interruption']),
    screen('availability-frequency', 'availability', 'Find your rhythm', 'Choose a routine you can come back to, week after week.', 1, ['preferred_training_frequency']),
    screen('availability-days', 'availability', 'Make room for your runs', 'Pick every day that could work. We’ll use these as options.', 1, ['training_days']),
  );
  if (requiresCurrentCapacityConfirmation(draft)) screens.push(screen('running-evidence', 'running', 'Does this still feel right?', 'Only confirm what you can comfortably repeat today.', 1, ['current_capacity_confirmation']));
  screens.push(
    screen('assessment', 'assessment', 'Your starting line', 'Take a moment to check your choices. You can still make changes.', 1),
    screen('coach', 'coach', 'Who’s in your corner?', 'Tap to hear each coach. Both coaches make the same training decisions.', 1, ['coach_selection', 'coach_introduction']),
  );
  return screens;
}

export function trainingProfileQuestionScreens(draft: FitnessAssessmentDraft, experimental5kPreviewEnabled: boolean): readonly OnboardingQuestionScreen[] {
  const screens: OnboardingQuestionScreen[] = [
    screen('running-history', 'running', 'A week in your shoes', 'Think about a typical week of running. Distance and time help us estimate your pace.', 3),
    screen('running-capacity', 'running', 'What feels comfortable?', 'Think about a run you could repeat today, at your own pace.', 3),
    screen('goal-target', 'goal', 'What’s your focus?', 'Give yourself a time to aim for or focus on showing up.', 2),
    screen('goal-preferences', 'goal', 'Make it yours', 'Choose your distance units and the time zone you train in.', 2),
    screen('running-profile-context', 'running', 'Your running routine', 'Think back over the last four weeks. A rough picture is enough.', 3),
    screen('running-profile-capacity', 'running', 'How far did you go?', 'Add the distance of your longest recent session if you know it.', 2),
    screen('running-effort', 'running', 'How does a run feel?', 'You know your effort better than a stopwatch does.', 3),
    screen('performance-details', 'performance', 'A run you remember', 'Share a recent result if you have one. It doesn’t have to be a personal best.', 3),
    ...(hasPerformanceDetails(draft) ? [screen('performance-context', 'performance', 'Behind the time', 'Give your result some context so we can understand the effort behind it.', 3)] : []),
    screen('availability-preferred', 'availability', 'Time for a longer run', 'Which available day gives you the most breathing room?', 1),
    screen('availability-unavailable', 'availability', 'Keep a day free', 'Travel, family, a day to yourself. Add any dates you want to keep clear.', 1),
  ];
  if (experimental5kPreviewEnabled && draft.goal === '5k') screens.push(screen('foundation-settings', 'goal', 'Your foundation block', 'Optional research settings for a draft plan.', 3));
  return screens;
}

export function onboardingQuestionScreens(draft: FitnessAssessmentDraft, mode: OnboardingFlowMode, experimental5kPreviewEnabled: boolean, focus?: string): readonly OnboardingQuestionScreen[] {
  if (mode === 'training_profile') return trainingProfileQuestionScreens(draft, experimental5kPreviewEnabled);
  const screens = initialOnboardingQuestionScreens(draft);
  const part = partForOnboardingFocus(focus);
  if (part === 'running-evidence') return [...screens, screen(part, 'running', 'Does this still feel right?', 'Only confirm what you can comfortably repeat today.', 1)];
  if (part === 'first5-check') return [...screens, screen(part, 'running', 'Before your first 5K', 'A few quick checks about where you’re starting.', 3)];
  return screens;
}

/** Backward-compatible initial-flow API for existing callers and focused blocker routes. */
export function activeOnboardingQuestionScreens(draft: FitnessAssessmentDraft, _experimental5kPreviewEnabled: boolean): readonly OnboardingQuestionScreen[] {
  return initialOnboardingQuestionScreens(draft);
}

export function resolveOnboardingQuestionScreen(screens: readonly OnboardingQuestionScreen[], routeStep: OnboardingStep, requestedPart?: string): OnboardingQuestionScreen {
  const requested = requestedPart ? screens.find((item) => item.id === requestedPart && item.routeStep === routeStep) : null;
  return requested ?? screens.find((item) => item.routeStep === routeStep) ?? screens[0]!;
}

export function indexOfOnboardingQuestionScreen(screens: readonly OnboardingQuestionScreen[], part: OnboardingQuestionPart): number {
  return screens.findIndex((item) => item.id === part);
}

export type OnboardingQuestionBodyGroup = 'running' | 'performance' | 'goal' | 'availability' | 'assessment' | 'coach';

/** Keeps every screen wired to a reusable body, including conditional first-5K and profile-only questions. */
export function onboardingQuestionBodyGroup(part: OnboardingQuestionPart): OnboardingQuestionBodyGroup {
  if (part === 'running-history' || part === 'running-capacity' || part === 'running-context' || part === 'running-profile-context' || part === 'running-profile-capacity' || part === 'running-effort' || part === 'running-evidence' || part === 'running-interruption' || part === 'first5-check') return 'running';
  if (part === 'performance-details' || part === 'performance-context') return 'performance';
  if (part === 'goal-choice' || part === 'goal-intent' || part === 'goal-target' || part === 'goal-dates' || part === 'goal-preferences' || part === 'foundation-settings') return 'goal';
  if (part === 'availability-frequency' || part === 'availability-days' || part === 'availability-preferred' || part === 'availability-unavailable') return 'availability';
  if (part === 'assessment') return 'assessment';
  if (part === 'coach') return 'coach';
  const exhaustive: never = part;
  return exhaustive;
}

export function partForOnboardingFocus(focus?: string): OnboardingQuestionPart | null {
  const map: Record<string, OnboardingQuestionPart> = {
    'weekly-running': 'running-history', 'longest-session-minutes': 'running-capacity', 'longest-session-date': 'running-capacity', 'comfortable-running-minutes': 'running-capacity',
    'current-training-context': 'running-context', 'running-effort': 'running-effort', 'running-evidence-confirmation': 'running-evidence', 'recent-interruption': 'running-interruption', 'health-concern': 'running-interruption',
    'adult-confirmation': 'first5-check', 'walking-comfort': 'first5-check', 'first-5k-experience': 'first5-check',
    goal: 'goal-choice', 'training-objective': 'goal-intent', 'plan-start-date': 'goal-dates', 'goal-date': 'goal-dates',
    'foundation-frequency': 'foundation-settings', 'preferred-training-frequency': 'availability-frequency', 'training-days': 'availability-days', 'available-minutes': 'availability-preferred', 'available-minutes-confirmation': 'availability-preferred',
    'unavailable-dates': 'availability-unavailable', 'coach-selection': 'coach', 'coach-introduction': 'coach',
  };
  return focus ? map[focus] ?? null : null;
}
