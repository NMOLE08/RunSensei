import type { OnboardingFlowMode } from './questionFlow';

export const onboardingReturnTargets = ['/plan', '/onboarding/assessment', '/profile'] as const;
export type OnboardingReturnTarget = typeof onboardingReturnTargets[number];

export function normalizeOnboardingReturnTo(value?: string | null): OnboardingReturnTarget | null {
  return onboardingReturnTargets.includes(value as OnboardingReturnTarget) ? value as OnboardingReturnTarget : null;
}

/** Training Profile always opens at its first optional section. */
export function trainingProfileEntryPath(returnTo: OnboardingReturnTarget = '/profile'): string {
  return `/onboarding/running?mode=training_profile&part=running-history&returnTo=${returnTo}`;
}

/** Backing out of the first Profile screen or saving its final screen returns to the caller. */
export function trainingProfileExitTarget(returnTo: OnboardingReturnTarget | null): OnboardingReturnTarget {
  return returnTo ?? '/profile';
}

export function onboardingContinueLabel(flowMode: OnboardingFlowMode, hasNext: boolean, returnTo: OnboardingReturnTarget | null): string {
  if (flowMode === 'training_profile') {
    if (returnTo && returnTo !== '/profile') return 'Save changes';
    return hasNext ? 'Continue' : 'Save training profile';
  }
  return returnTo ? 'Save changes' : 'Continue';
}
