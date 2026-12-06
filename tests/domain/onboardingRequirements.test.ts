import { editPathForRequirement, isReadyForCoachSelection, missingOnboardingRequirements, missingRequirementsForStep, requiresCurrentCapacityConfirmation, requiresCurrentTrainingContext, requiresEstablishedRunningEvidence, requiresWeeklyPacePair, targetForAssessmentMissing } from '@/domain/assessment/onboardingRequirements';
import { emptyFitnessAssessmentDraft, type FitnessAssessmentDraft } from '@/domain/assessment/types';

function draft(goal: FitnessAssessmentDraft['goal']): FitnessAssessmentDraft {
  return { ...emptyFitnessAssessmentDraft('account-a', 'Asia/Kolkata'), goal, trainingObjective: 'finish', currentTrainingStatus: 'first_time_runner', interruption: 'none', planStartDate: '2026-11-10', trainingDays: [6] };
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

it('keeps target time optional and coach selection final', () => {
  const value = draft('half_marathon');
  expect(missingOnboardingRequirements({ ...value, targetTimeSeconds: '' })).toEqual(['coach_selection', 'coach_introduction']);
  expect(missingOnboardingRequirements({ ...value, coachId: 'moss' })).toEqual(['coach_introduction']);
  expect(missingOnboardingRequirements({ ...value, coachId: 'moss', coachIntroAcknowledged: true })).toEqual([]);
});

it('retains focused legacy edit routes for existing saved assessments', () => {
  expect(targetForAssessmentMissing(['recent longest session'])).toEqual({ step: 'running', focus: 'longest-session-minutes', label: 'longest recent session duration' });
  expect(editPathForRequirement('longest_session_minutes')).toBe('/onboarding/running?returnTo=%2Fplan&focus=longest-session-minutes');
});
