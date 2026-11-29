import { emptyFitnessAssessmentDraft } from '@/domain/assessment/types';
import type { OnboardingStep } from '@/domain/assessment/onboardingRequirements';
import { activeOnboardingQuestionScreens, partForOnboardingFocus, resolveOnboardingQuestionScreen } from '@/features/onboarding/questionFlow';
import { planBlockerExplanation, planBlockerForReasonCode, primaryPlanBlockerFor } from '@/features/execution/planBlockerRouting';

const draft = () => ({
  ...emptyFitnessAssessmentDraft('account-a', 'Asia/Kolkata'),
  goal: '10k' as const,
  currentTrainingStatus: 'currently_training' as const,
  first5kExperience: 'substantial' as const,
});

describe('plan blocker routing', () => {
  it('routes weekly-running blockers to the exact weekly-running question', () => {
    const blocker = planBlockerForReasonCode('weekly_running_below_candidate_entry');
    expect(blocker).toMatchObject({
      route: '/onboarding/running',
      part: 'running-history',
      focus: 'weekly-running',
      actionLabel: 'Review weekly running',
    });
    expect(blocker?.path).toContain('returnTo=/plan');
    expect(blocker?.path).toContain('part=running-history');
    expect(blocker?.path).toContain('focus=weekly-running');
  });

  it('states the truthful goal-specific entry thresholds', () => {
    expect(planBlockerExplanation('weekly_running_below_candidate_entry', 'half_marathon')).toContain('90 recent weekly running minutes');
    expect(planBlockerExplanation('weekly_running_below_candidate_entry', 'marathon')).toContain('180 recent weekly running minutes');
    expect(planBlockerExplanation('comfortable_running_below_candidate_entry', '10k')).toContain('30 minutes');
  });

  it('routes current-capacity blockers to the confirmation question', () => {
    const blocker = planBlockerForReasonCode('current_capacity_not_confirmed');
    expect(blocker).toMatchObject({
      route: '/onboarding/running',
      part: 'running-evidence',
      focus: 'running-evidence-confirmation',
      actionLabel: 'Confirm current capacity',
    });
    expect(blocker?.explanation).toContain('repeat today');
  });

  it('maps training days, frequency, date, and objective blockers to their questions', () => {
    expect(planBlockerForReasonCode('insufficient_training_days')).toMatchObject({
      route: '/onboarding/availability', part: 'availability-days', focus: 'training-days', actionLabel: 'Review training days',
    });
    expect(planBlockerForReasonCode('foundation_frequency_required')).toMatchObject({
      route: '/onboarding/goal', part: 'foundation-settings', focus: 'foundation-frequency', actionLabel: 'Choose weekly training frequency',
    });
    expect(planBlockerForReasonCode('insufficient_preferred_frequency')).toMatchObject({
      route: '/onboarding/availability', part: 'availability-frequency', focus: 'preferred-training-frequency', actionLabel: 'Review preferred frequency',
    });
    expect(planBlockerForReasonCode('goal_date_infeasible')).toMatchObject({
      route: '/onboarding/goal', part: 'goal-dates', focus: 'goal-date', actionLabel: 'Review goal date',
    });
    expect(planBlockerForReasonCode('invalid_start_date')).toMatchObject({
      route: '/onboarding/goal', part: 'goal-dates', focus: 'plan-start-date', actionLabel: 'Review plan start date',
    });
    expect(planBlockerForReasonCode('training_objective_required')).toMatchObject({
      route: '/onboarding/goal', part: 'goal-intent', focus: 'training-objective', actionLabel: 'Review training objective',
    });
    expect(planBlockerForReasonCode('half_marathon_objective_not_authored')).toMatchObject({
      route: '/onboarding/goal', part: 'goal-intent', focus: 'training-objective', actionLabel: 'Review training objective',
    });
  });

  it('keeps the mapped part reachable in the question flow', () => {
    const cases = [
      'weekly_running_below_candidate_entry',
      'current_capacity_not_confirmed',
      'insufficient_training_days',
      'foundation_frequency_required',
      'goal_date_infeasible',
      'training_objective_required',
    ] as const;
    const screens = activeOnboardingQuestionScreens(draft(), true);
    for (const reasonCode of cases) {
      const blocker = planBlockerForReasonCode(reasonCode);
      expect(blocker).not.toBeNull();
      if (!blocker) continue;
      const step = blocker.route.replace('/onboarding/', '') as OnboardingStep;
      expect(partForOnboardingFocus(blocker.focus)).toBe(blocker.part);
      expect(resolveOnboardingQuestionScreen(screens, step, blocker.part).id).toBe(blocker.part);
    }
  });

  it('selects one primary actionable route without dropping the other explanations', () => {
    const primary = primaryPlanBlockerFor(['weekly_running_below_candidate_entry', 'current_capacity_not_confirmed']);
    expect(primary).toMatchObject({ reasonCode: 'current_capacity_not_confirmed', focus: 'running-evidence-confirmation' });
    expect(planBlockerForReasonCode('weekly_running_below_candidate_entry')?.explanation).toContain('weekly running');
  });
});
