import { editPathForRequirement, isReadyForCoachSelection, missingOnboardingRequirements, missingRequirementsForStep, requiresCurrentCapacityConfirmation, requiresCurrentTrainingContext, requiresEstablishedRunningEvidence, requiresWeeklyPacePair, requirementsForOnboardingFocus, targetForAssessmentMissing, validationIssueForRequirement } from '@/domain/assessment/onboardingRequirements';
import { emptyFitnessAssessmentDraft } from '@/domain/assessment/types';

function completeDraft() {
  return {
    ...emptyFitnessAssessmentDraft('account-a', 'Asia/Kolkata'),
    weeklyMinutes: '90', longestSessionMinutes: '30', longestSessionDate: '2026-10-30', comfortableRunMinutes: '20', interruption: 'none' as const,
    weeklyDistance: '12', trainingObjective: 'finish' as const,
    adultAgeConfirmed: true, canWalk30MinutesComfortably: true, first5kExperience: 'none_or_limited' as const,
    planStartDate: '2026-11-10', trainingDays: [1, 3, 6], minuteLimits: { 1: '30', 3: '30', 6: '40' }, minuteLimitConfirmedDays: [1, 3, 6],
  };
}

it('blocks the running step when the assessment-required longest-session evidence is blank', () => {
  const draft = { ...completeDraft(), first5kExperience: 'substantial' as const, longestSessionMinutes: '', longestSessionDate: '' };
  expect(missingRequirementsForStep(draft, 'running')).toEqual(expect.arrayContaining(['longest_session_minutes', 'longest_session_date']));
});

it('does not force a true beginner 5K runner to invent established-running evidence', () => {
  const draft = { ...completeDraft(), weeklyMinutes: '', weeklyDistance: '', longestSessionMinutes: '', longestSessionDate: '', comfortableRunMinutes: '' };
  expect(missingOnboardingRequirements(draft)).not.toEqual(expect.arrayContaining(['recent_weekly_running', 'longest_session_minutes', 'longest_session_date', 'comfortable_running_minutes']));
});

it('treats an explicit no-interruption answer as complete rather than unknown', () => {
  expect(missingOnboardingRequirements(completeDraft())).not.toContain('recent_interruption');
});

it('does not make legacy per-day time evidence a requirement in the simplified availability flow', () => {
  const draft = { ...completeDraft(), minuteLimitConfirmedDays: [] };
  expect(missingRequirementsForStep(draft, 'availability')).not.toEqual(expect.arrayContaining(['available_minutes', 'available_minutes_confirmation']));
  expect(missingOnboardingRequirements(draft)).not.toEqual(expect.arrayContaining(['available_minutes', 'available_minutes_confirmation']));
});

it('routes a grouped assessment message to the actual longest-session field', () => {
  expect(targetForAssessmentMissing(['recent longest session'])).toEqual({ step: 'running', focus: 'longest-session-minutes', label: 'longest recent session duration' });
  expect(editPathForRequirement('longest_session_minutes')).toBe('/onboarding/running?returnTo=%2Fplan&focus=longest-session-minutes');
});

it('does not make optional performance evidence a required onboarding field', () => {
  expect(missingRequirementsForStep(completeDraft(), 'performance')).toEqual([]);
});

it('makes coach choice the final presentation-only onboarding requirement', () => {
  const draft = completeDraft();
  expect(missingOnboardingRequirements(draft)).toEqual(['coach_selection', 'coach_introduction']);
  expect(isReadyForCoachSelection(draft)).toBe(true);
  expect(missingRequirementsForStep(draft, 'coach')).toEqual(['coach_selection', 'coach_introduction']);
  expect(missingOnboardingRequirements({ ...draft, coachId: 'moss' })).toEqual(['coach_introduction']);
  expect(missingOnboardingRequirements({ ...draft, coachId: 'moss', coachIntroAcknowledged: true })).toEqual([]);
});

it('does not require first-5K declarations for other distance goals', () => {
  for (const goal of ['10k', 'half_marathon', 'marathon'] as const) {
    const missing = missingOnboardingRequirements({ ...completeDraft(), goal, adultAgeConfirmed: null, canWalk30MinutesComfortably: null, first5kExperience: 'unknown' });
    expect(missing).not.toEqual(expect.arrayContaining(['adult_confirmation']));
    expect(missing).not.toContain('walking_comfort');
    expect(missing).not.toContain('first_5k_experience');
  }
});

it('requests minutes explicitly when only distance is supplied for a current half-marathon baseline', () => {
  const missing = missingOnboardingRequirements({ ...completeDraft(), goal: 'half_marathon', currentTrainingStatus: 'currently_training', weeklyMinutes: '', weeklyDistance: '12' });
  expect(missing).toContain('weekly_running_minutes');
  expect(missing).toContain('current_capacity_confirmation');
});

it('requires an explicit objective and paired time-distance evidence for an established runner', () => {
  const missing = missingOnboardingRequirements({
    ...completeDraft(),
    goal: '10k',
    currentTrainingStatus: 'currently_training',
    currentCapabilityConfirmedAt: '2026-11-29',
    trainingObjective: 'unknown',
    weeklyDistance: '',
  });
  expect(missing).toEqual(expect.arrayContaining(['training_objective', 'weekly_running_distance']));
});

it.each(['5k', '10k', 'half_marathon', 'marathon', 'habit'] as const)('requires both weekly pace values for an established %s runner', (goal) => {
  const draft = { ...completeDraft(), goal, first5kExperience: 'substantial' as const };
  expect(requiresWeeklyPacePair(draft)).toBe(true);
  expect(missingOnboardingRequirements({ ...draft, weeklyDistance: '' })).toContain('weekly_running_distance');
  expect(missingOnboardingRequirements({ ...draft, weeklyMinutes: '' })).toContain('weekly_running_minutes');
  expect(missingOnboardingRequirements({ ...draft, weeklyMinutes: '', weeklyDistance: '' })).toContain('recent_weekly_running');
});

it('keeps the weekly pace pair for an unresolved 5K experience until the beginner pathway is explicit', () => {
  const unresolved = { ...completeDraft(), goal: '5k' as const, first5kExperience: 'unknown' as const, weeklyDistance: '' };
  expect(requiresWeeklyPacePair(unresolved)).toBe(true);
  expect(missingOnboardingRequirements(unresolved)).toContain('weekly_running_distance');
});

it('keeps a true beginner 5K free of the weekly pace pair but not other goal intent', () => {
  const beginner = { ...completeDraft(), goal: '5k' as const, first5kExperience: 'none_or_limited' as const, weeklyMinutes: '', weeklyDistance: '', trainingObjective: 'unknown' as const };
  expect(requiresWeeklyPacePair(beginner)).toBe(false);
  const missing = missingOnboardingRequirements(beginner);
  expect(missing).not.toEqual(expect.arrayContaining(['recent_weekly_running', 'weekly_running_minutes', 'weekly_running_distance']));
  expect(missing).toContain('training_objective');
});

it('keeps the finish/improve objective independent of an optional target time', () => {
  const performance = { ...completeDraft(), trainingObjective: 'improve_performance' as const, targetTimeSeconds: '' };
  expect(missingOnboardingRequirements(performance)).not.toContain('training_objective');

  const targetOnly = { ...completeDraft(), trainingObjective: 'unknown' as const, targetTimeSeconds: '1200' };
  expect(missingOnboardingRequirements(targetOnly)).toContain('training_objective');
  expect(missingOnboardingRequirements({ ...targetOnly, trainingObjective: 'finish' })).not.toContain('training_objective');
});

it('maps a weekly-running validation route to the specific missing requirement and message', () => {
  expect(requirementsForOnboardingFocus('weekly-running')).toEqual(['weekly_running_minutes', 'weekly_running_distance', 'recent_weekly_running']);
  expect(validationIssueForRequirement('weekly_running_minutes')).toMatchObject({
    target: { step: 'running', focus: 'weekly-running' },
    message: 'Enter your recent weekly running time for this event-preparation check.',
  });
});

it('does not mistake optional V2 running-frequency context for required weekly running evidence', () => {
  const draft = {
    ...completeDraft(),
    goal: 'half_marathon' as const,
    currentTrainingStatus: 'currently_training' as const,
    observedWeeklyRunFrequency: 2 as const,
    weeklyMinutes: '',
    weeklyDistance: '12',
  };
  const missing = missingOnboardingRequirements(draft);
  expect(missing).toContain('weekly_running_minutes');
  expect(missing).not.toContain('recent_weekly_running');
  expect(missing).not.toContain('observed_weekly_run_frequency' as never);
});

it('does not demand false current-capacity confirmation from a returning runner', () => {
  const missing = missingOnboardingRequirements({ ...completeDraft(), goal: 'half_marathon', currentTrainingStatus: 'returning_after_break' });
  expect(missing).not.toContain('current_capacity_confirmation');
});

it.each(['10k', 'half_marathon', 'marathon'] as const)('requires current-capacity confirmation for a currently training %s event runner', (goal) => {
  const draft = { ...completeDraft(), goal, currentTrainingStatus: 'currently_training' as const, currentCapabilityConfirmedAt: '' };
  expect(requiresCurrentCapacityConfirmation(draft)).toBe(true);
  expect(missingOnboardingRequirements(draft)).toContain('current_capacity_confirmation');
});

it.each(['10k', 'half_marathon', 'marathon'] as const)('requires an explicit current-training context for a %s event runner', (goal) => {
  const draft = { ...completeDraft(), goal, currentTrainingStatus: 'unknown' as const };
  expect(requiresCurrentTrainingContext(draft)).toBe(true);
  expect(missingOnboardingRequirements(draft)).toContain('current_training_context');
});

it('does not treat foundation confirmation as event-distance current-capacity confirmation', () => {
  const draft = { ...completeDraft(), goal: 'half_marathon' as const, currentTrainingStatus: 'currently_training' as const, currentCapabilityConfirmedAt: '', foundationEvidenceConfirmedAt: '2026-11-29' };
  expect(missingOnboardingRequirements(draft)).toContain('current_capacity_confirmation');
});

it('requires current-capacity confirmation only for the established 5K event pathway', () => {
  const established = { ...completeDraft(), goal: '5k' as const, first5kExperience: 'substantial' as const, currentTrainingStatus: 'currently_training' as const, currentCapabilityConfirmedAt: '' };
  const beginner = { ...established, first5kExperience: 'none_or_limited' as const };
  expect(requiresCurrentCapacityConfirmation(established)).toBe(true);
  expect(missingOnboardingRequirements(established)).toContain('current_capacity_confirmation');
  expect(requiresCurrentCapacityConfirmation(beginner)).toBe(false);
  expect(missingOnboardingRequirements(beginner)).not.toContain('current_capacity_confirmation');
});

it('keeps established evidence and current-training context for an unresolved 5K pathway', () => {
  const unresolved = {
    ...completeDraft(),
    goal: '5k' as const,
    first5kExperience: 'unknown' as const,
    currentTrainingStatus: 'unknown' as const,
    weeklyMinutes: '',
    weeklyDistance: '',
    longestSessionMinutes: '',
    longestSessionDate: '',
    comfortableRunMinutes: '',
  };
  expect(requiresEstablishedRunningEvidence(unresolved)).toBe(true);
  expect(requiresCurrentTrainingContext(unresolved)).toBe(true);
  expect(missingOnboardingRequirements(unresolved)).toEqual(expect.arrayContaining(['recent_weekly_running', 'weekly_running_distance', 'current_training_context']));
});

it('uses the established-running context for habit without requiring event current-capacity confirmation', () => {
  const habit = { ...completeDraft(), goal: 'habit' as const, currentTrainingStatus: 'unknown' as const };
  expect(requiresCurrentTrainingContext(habit)).toBe(true);
  expect(missingOnboardingRequirements(habit)).toContain('current_training_context');
  expect(requiresCurrentCapacityConfirmation({ ...habit, currentTrainingStatus: 'currently_training' })).toBe(false);
});

it('never asks a returning or first-time event runner to certify historical capacity as current', () => {
  for (const goal of ['10k', 'half_marathon', 'marathon'] as const) {
    for (const currentTrainingStatus of ['returning_after_break', 'first_time_runner'] as const) {
      const draft = { ...completeDraft(), goal, currentTrainingStatus, currentCapabilityConfirmedAt: '' };
      expect(requiresCurrentCapacityConfirmation(draft)).toBe(false);
      expect(missingOnboardingRequirements(draft)).not.toContain('current_capacity_confirmation');
    }
  }
});

it('keeps legacy unanswered 5K confirmations unknown, while explicit No remains a valid answer', () => {
  const unanswered = { ...completeDraft(), adultAgeConfirmed: null, canWalk30MinutesComfortably: null };
  expect(missingOnboardingRequirements(unanswered)).toEqual(expect.arrayContaining(['adult_confirmation', 'walking_comfort']));
  const explicitNo = { ...completeDraft(), adultAgeConfirmed: false, canWalk30MinutesComfortably: false };
  expect(missingOnboardingRequirements(explicitNo)).not.toEqual(expect.arrayContaining(['adult_confirmation', 'walking_comfort']));
});
