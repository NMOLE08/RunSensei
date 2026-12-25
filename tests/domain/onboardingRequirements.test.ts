import { editPathForRequirement, isReadyForCoachSelection, missingOnboardingRequirements, missingRequirementsForStep, requiresCurrentCapacityConfirmation, requiresCurrentTrainingContext, requiresEstablishedRunningEvidence, requiresWeeklyPacePair, targetForAssessmentMissing } from '@/domain/assessment/onboardingRequirements';
import { emptyFitnessAssessmentDraft, type FitnessAssessmentDraft } from '@/domain/assessment/types';

function draft(goal: FitnessAssessmentDraft['goal']): FitnessAssessmentDraft {
  return { ...emptyFitnessAssessmentDraft('account-a', 'Asia/Kolkata'), goal, trainingObjective: 'finish', currentTrainingStatus: 'first_time_runner', interruption: 'none', planStartDate: '2026-11-10', preferredTrainingFrequency: 2, trainingDays: [2, 6] };
}

it.each(['5k', '10k', 'half_marathon', 'marathon'] as const)('does not demand invented running history for %s', (goal) => {
  const value = draft(goal);
  const missing = missingOnboardingRequirements(value);
  expect(missing).toEqual(['coach_selection', 'coach_introduction']);
  expect(missingRequirementsForStep(value, 'running')).toEqual([]);
  expect(requiresEstablishedRunningEvidence(value)).toBe(false);
  expect(requiresWeeklyPacePair(value)).toBe(false);
  expect(requiresCurrentCapacityConfirmation(value)).toBe(false);
  expect(isReadyForCoachSelection(value)).toBe(true);
});

it('requires goal, objective, context, start date, safety answer and a genuinely available day', () => {
  const value = { ...draft('10k'), trainingObjective: 'unknown' as const, currentTrainingStatus: 'unknown' as const, interruption: 'unknown' as const, planStartDate: '', trainingDays: [] };
  expect(missingOnboardingRequirements(value)).toEqual(expect.arrayContaining(['training_objective', 'current_training_context', 'recent_interruption', 'plan_start_date', 'training_days']));
  expect(requiresCurrentTrainingContext(value)).toBe(true);
});

it('requires a real start date and a real event date only for fixed events', () => {
  const value = draft('5k');
  const dateRequirements = (changes: Partial<FitnessAssessmentDraft>) =>
    missingRequirementsForStep({ ...value, ...changes }, 'goal');

  expect(dateRequirements({ planStartDate: '' })).toEqual(['plan_start_date']);
  expect(dateRequirements({ planStartDate: '2026-02-30' })).toEqual(['plan_start_date']);
  expect(dateRequirements({ goalDateFixed: true, goalDate: '' })).toEqual(['goal_date']);
  expect(dateRequirements({ goalDateFixed: true, goalDate: '2026-11-31' })).toEqual(['goal_date']);
  expect(dateRequirements({ goalDateFixed: true, goalDate: '2027-03-14' })).toEqual([]);
  expect(dateRequirements({ goalDateFixed: false, goalDate: '' })).toEqual([]);
});

it('keeps target time optional and requires a confirmed coach', () => {
  const value = draft('half_marathon');
  expect(missingOnboardingRequirements({ ...value, targetTimeSeconds: '' })).toEqual(['coach_selection', 'coach_introduction']);
  expect(missingOnboardingRequirements({ ...value, coachId: 'moss' })).toEqual(['coach_introduction']);
  expect(missingOnboardingRequirements({ ...value, coachId: 'moss', coachIntroAcknowledged: true })).toEqual([]);
});

it('retains focused legacy edit routes for existing saved assessments', () => {
  expect(targetForAssessmentMissing(['recent longest session'])).toEqual({ step: 'running', focus: 'longest-session-minutes', label: 'longest recent session duration' });
  expect(editPathForRequirement('longest_session_minutes')).toBe('/onboarding/running?returnTo=%2Fplan&focus=longest-session-minutes');
});


it.each(['5k', '10k', 'half_marathon', 'marathon'] as const)('enforces the schedule for both %s objectives', (goal) => {
  const value = draft(goal);
  expect(missingRequirementsForStep({ ...value, trainingDays: [2] }, 'availability')).toEqual(['training_days']);
  expect(missingRequirementsForStep({ ...value, preferredTrainingFrequency: 3 }, 'availability')).toEqual(['training_days']);
  const performance = { ...value, preferredTrainingFrequency: 3 as const, trainingObjective: 'improve_performance' as const };
  expect(missingRequirementsForStep(performance, 'availability')).toEqual(['training_days']);
  expect(missingRequirementsForStep({ ...performance, preferredTrainingFrequency: 2, trainingDays: [0, 2, 6] }, 'availability')).toEqual(['preferred_training_frequency']);
  expect(missingRequirementsForStep({ ...performance, preferredTrainingFrequency: 3, trainingDays: [0, 2, 6] }, 'availability')).toEqual([]);
});

it('requires a race selection when resuming a legacy habit draft', () => {
  expect(missingRequirementsForStep(draft('habit'), 'goal')).toContain('goal');
});

it('requires a frequency and exactly the selected number of distinct weekdays', () => {
  const value = draft('5k');
  for (const preferredTrainingFrequency of ['unknown', 4, '5_plus'] as const) {
    expect(missingRequirementsForStep({ ...value, preferredTrainingFrequency }, 'availability'))
      .toContain('preferred_training_frequency');
  }
  for (const preferredTrainingFrequency of [2, 3] as const) {
    for (const count of [1, 2, 3, 4]) {
      const trainingDays = [0, 2, 4, 6].slice(0, count);
      const candidate = { ...value, preferredTrainingFrequency, trainingDays };
      expect(isReadyForCoachSelection(candidate)).toBe(count === preferredTrainingFrequency);
    }
  }
  expect(isReadyForCoachSelection({ ...value, trainingDays: [1, 1] })).toBe(false);
});
