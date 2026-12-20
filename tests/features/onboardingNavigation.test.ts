import { normalizeOnboardingReturnTo, onboardingContinueLabel, trainingProfileEntryPath, trainingProfileExitTarget } from '@/features/onboarding/onboardingNavigation';

describe('onboarding navigation', () => {
  it('accepts only the supported return destinations', () => {
    expect(normalizeOnboardingReturnTo('/plan')).toBe('/plan');
    expect(normalizeOnboardingReturnTo('/onboarding/assessment')).toBe('/onboarding/assessment');
    expect(normalizeOnboardingReturnTo('/profile')).toBe('/profile');
    expect(normalizeOnboardingReturnTo('/settings')).toBeNull();
    expect(normalizeOnboardingReturnTo('/plan?unexpected=1')).toBeNull();
    expect(normalizeOnboardingReturnTo(undefined)).toBeNull();
  });

  it('opens Training Profile at its first optional section and returns to the caller', () => {
    expect(trainingProfileEntryPath()).toBe('/onboarding/running?mode=training_profile&part=running-history&returnTo=/profile');
    expect(trainingProfileEntryPath('/plan')).toBe('/onboarding/running?mode=training_profile&part=running-history&returnTo=/plan');
    expect(trainingProfileEntryPath('/onboarding/assessment')).toBe('/onboarding/running?mode=training_profile&part=running-history&returnTo=/onboarding/assessment');
    expect(trainingProfileExitTarget(null)).toBe('/profile');
    expect(trainingProfileExitTarget('/plan')).toBe('/plan');
    expect(trainingProfileExitTarget('/profile')).toBe('/profile');
  });

  it('saves and continues through optional sections, then saves on the final section', () => {
    expect(onboardingContinueLabel('training_profile', true, '/profile')).toBe('Continue');
    expect(onboardingContinueLabel('training_profile', false, '/profile')).toBe('Save training profile');
    expect(onboardingContinueLabel('training_profile', true, '/plan')).toBe('Save changes');
    expect(onboardingContinueLabel('training_profile', true, '/onboarding/assessment')).toBe('Save changes');
    expect(onboardingContinueLabel('training_profile', false, '/plan')).toBe('Save changes');
    expect(onboardingContinueLabel('initial', true, null)).toBe('Continue');
    expect(onboardingContinueLabel('initial', true, '/plan')).toBe('Save changes');
  });
});
