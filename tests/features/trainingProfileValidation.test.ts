import { emptyFitnessAssessmentDraft, type FitnessAssessmentDraft } from '@/domain/assessment/types';
import { trainingProfileQuestionScreens, type OnboardingQuestionPart } from '@/features/onboarding/questionFlow';
import { validateTrainingProfileStep } from '@/features/onboarding/trainingProfileValidation';

const blank = emptyFitnessAssessmentDraft('test-runner', 'Asia/Kolkata');
function validate(part: OnboardingQuestionPart, changes: Partial<FitnessAssessmentDraft> = {}) {
  return validateTrainingProfileStep({ ...blank, ...changes }, part, { today: '2026-12-20' });
}

it('requires both weekly values when running history is entered and accepts a genuine zero', () => {
  expect(validate('running-history').emptyAction).toBe('No recent running history');
  expect(validate('running-history', { weeklyMinutes: '30' }).error).toBeDefined();
  expect(validate('running-history', { weeklyMinutes: '0', weeklyDistance: '2' }).error).toBeDefined();
  expect(validate('running-history', { weeklyMinutes: '0', weeklyDistance: '0' })).toEqual({});
});

it('requires a real date for a longest session and accepts zero comfortable minutes', () => {
  expect(validate('running-capacity', { longestSessionMinutes: '25', longestSessionDate: '2026-02-30', comfortableRunMinutes: '0' }).error).toBeDefined();
  expect(validate('running-capacity', { longestSessionMinutes: '25', longestSessionDate: '2026-12-19', comfortableRunMinutes: '0' })).toEqual({});
});

it('prompts for a target time only when the runner selects that choice', () => {
  expect(validate('goal-target')).toEqual({});
  expect(validate('goal-target', { goalFocus: 'target_time', targetTimeSeconds: '0' }).error).toBeDefined();
  expect(validate('goal-target', { goalFocus: 'target_time', targetTimeSeconds: '1500' })).toEqual({});
  expect(validate('goal-preferences', { timezone: 'invalid' }).error).toBeDefined();
});

it('skips performance context without a result and requires complete details and context when entered', () => {
  expect(validate('performance-details').emptyAction).toBe('No recent result');
  expect(trainingProfileQuestionScreens(blank, false).some(screen => screen.id === 'performance-context')).toBe(false);
  expect(validate('performance-details', { performanceDistanceMeters: '5000' }).error).toBeDefined();
  const result = { performanceDistanceMeters: '5000', performanceSeconds: '1500', performanceDate: '2026-12-19' };
  expect(validate('performance-details', result)).toEqual({});
  expect(trainingProfileQuestionScreens({ ...blank, ...result }, false).some(screen => screen.id === 'performance-context')).toBe(true);
  expect(validate('performance-context', { performanceKind: 'race', performanceEffort: 'hard' }).error).toBeDefined();
  expect(validate('performance-context', { performanceKind: 'race', performanceEffort: 'hard', performanceQuality: 'reliable' })).toEqual({});
});

it('provides a clear route forward for runners without recent training or dates to avoid', () => {
  expect(validate('running-profile-context', { observedWeeklyRunFrequency: 0, runningConsistency: 'currently_inactive' })).toEqual({});
  expect(validate('running-effort').emptyAction).toBe('No recent runs to describe');
  expect(validate('running-effort', { easyRunTalkTest: 'full_sentences' }).error).toBeDefined();
  expect(validate('availability-preferred')).toEqual({});
  expect(validate('availability-unavailable').emptyAction).toBe('No dates to avoid');
  expect(validate('availability-unavailable', { unavailableDates: '2026-12-29, 2027-01-03' })).toEqual({});
  expect(validate('availability-unavailable', { unavailableDates: '2026-12-29, 2027-02-30' }).error).toBeDefined();
});
