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
    screen('goal-choice', 'goal', 'What are you working toward?', 'Choose the distance that matters most right now.', 1, ['goal']),
    screen('goal-intent', 'goal', 'What is your objective?', 'Choose whether you want to finish or improve performance.', 1, ['training_objective']),
    screen('goal-dates', 'goal', 'When do you want to begin?', 'Choose the date you want training to start.', draft.goalDateFixed ? 2 : 1, draft.goalDateFixed ? ['plan_start_date', 'goal_date'] : ['plan_start_date']),
  ];
  screens.push(screen('running-context', 'running', 'Your running today', 'Tell us whether you run now, are returning, or are just starting.', 3, ['current_training_context']));
  if (requiresEstablishedRunningEvidence(draft)) {
    screens.push(
      screen('running-context', 'running', 'Your running today', 'This separates current training from older running history.', 3, ['current_training_context']),
      screen('running-history', 'running', 'Your recent running', 'These totals establish workload and numerical pace evidence.', 3, ['recent_weekly_running', 'weekly_running_minutes', 'weekly_running_distance']),
      screen('running-capacity', 'running', 'Your current endurance', 'Use what you can comfortably do now, not an old personal best.', 3, ['longest_session_minutes', 'longest_session_date', 'comfortable_running_minutes']),
    );
  }
  screens.push(
    screen('running-interruption', 'running', 'Any recent interruption?', 'A break can change the training you’re ready for today.', 2, ['recent_interruption']),
    screen('availability-frequency', 'availability', 'How often would you prefer to train?', 'Finish plans schedule 2 sessions per week. Performance plans require 3.', 1, ['preferred_training_frequency']),
    screen('availability-days', 'availability', 'Which days can you train?', 'Choose every day that is genuinely available to you.', 1, ['training_days']),
  );
  if (requiresCurrentCapacityConfirmation(draft)) screens.push(screen('running-evidence', 'running', 'Confirm your current evidence', 'Confirm only facts that describe what you can repeat today.', 1, ['current_capacity_confirmation']));
  screens.push(
    screen('assessment', 'assessment', 'Your starting point', 'Review your saved information before continuing.', 1),
    screen('coach', 'coach', 'Choose your coach', 'Different coaches. Same finish line.', 1, ['coach_selection', 'coach_introduction']),
  );
  return screens;
}

export function trainingProfileQuestionScreens(draft: FitnessAssessmentDraft, experimental5kPreviewEnabled: boolean): readonly OnboardingQuestionScreen[] {
  const screens: OnboardingQuestionScreen[] = [
    screen('running-history', 'running', 'Your recent running', 'Optional history improves the starting point and pace estimate.', 3),
    screen('running-capacity', 'running', 'Your current endurance', 'Add a longest recent session only if you have one.', 3),
    screen('goal-target', 'goal', 'Target and consistency', 'Optional goal details can make future guidance more specific.', 2),
    screen('goal-preferences', 'goal', 'Display preferences', 'Choose how training information is presented.', 2),
    screen('running-profile-context', 'running', 'Running pattern', 'Optional context helps describe your recent routine.', 3),
    screen('running-profile-capacity', 'running', 'Distance context', 'Optional distance evidence can improve pace estimates.', 2),
    screen('running-effort', 'running', 'How your runs feel', 'Optional effort details support future guidance.', 3),
    screen('performance-details', 'performance', 'A recent result, if you have one', 'Record a completed effort, not a goal.', 3),
    ...(hasPerformanceDetails(draft) ? [screen('performance-context', 'performance', 'About that effort', 'Describe the completed effort so we can interpret the result.', 3)] : []),
    screen('availability-preferred', 'availability', 'Which day suits your longest workout?', 'We will try to use it while preserving recovery between sessions.', 1),
    screen('availability-unavailable', 'availability', 'Dates to avoid', 'Add known exceptions if you have them.', 1),
  ];
  if (experimental5kPreviewEnabled && draft.goal === '5k') screens.push(screen('foundation-settings', 'goal', 'Foundation research settings', 'Optional settings for the draft-only foundation pathway.', 3));
  return screens;
}

export function onboardingQuestionScreens(draft: FitnessAssessmentDraft, mode: OnboardingFlowMode, experimental5kPreviewEnabled: boolean, focus?: string): readonly OnboardingQuestionScreen[] {
  if (mode === 'training_profile') return trainingProfileQuestionScreens(draft, experimental5kPreviewEnabled);
  const screens = initialOnboardingQuestionScreens(draft);
  const part = partForOnboardingFocus(focus);
  if (part === 'running-evidence') return [...screens, screen(part, 'running', 'Confirm your current evidence', 'Confirm only facts that describe what you can repeat today.', 1)];
  if (part === 'first5-check') return [...screens, screen(part, 'running', 'First 5K pathway check', 'Review the answers that describe your current experience.', 3)];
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
