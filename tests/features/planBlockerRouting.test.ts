import { emptyFitnessAssessmentDraft } from '@/domain/assessment/types';
import type { OnboardingStep } from '@/domain/assessment/onboardingRequirements';
import { onboardingQuestionScreens, partForOnboardingFocus, resolveOnboardingQuestionScreen } from '@/features/onboarding/questionFlow';
import { planBlockerExplanation, planBlockerForReasonCode, primaryPlanBlockerFor, reviewActionsForPlanBlockers } from '@/features/execution/planBlockerRouting';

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
      route: '/onboarding/goal', part: 'foundation-settings', focus: 'foundation-frequency', actionLabel: 'Choose weekly training frequency', mode: 'training_profile',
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
    for (const reasonCode of cases) {
      const blocker = planBlockerForReasonCode(reasonCode);
      expect(blocker).not.toBeNull();
      if (!blocker) continue;
      const value = blocker.part === 'foundation-settings' ? { ...draft(), goal: '5k' as const } : draft();
      const screens = onboardingQuestionScreens(value, blocker.mode ?? 'initial', true, blocker.focus);
      const step = blocker.route.replace('/onboarding/', '') as OnboardingStep;
      expect(partForOnboardingFocus(blocker.focus)).toBe(blocker.part);
      expect(resolveOnboardingQuestionScreen(screens, step, blocker.part).id).toBe(blocker.part);
    }
  });

  it('opens deferred blocker questions in Training Profile mode', () => {
    const foundation = planBlockerForReasonCode('foundation_frequency_required');
    const availableMinutes = planBlockerForReasonCode('session_exceeds_time_limit');
    const foundationEvidence = planBlockerForReasonCode('current_foundation_evidence_required');
    expect(foundation?.path).toContain('mode=training_profile');
    expect(availableMinutes?.path).toContain('mode=training_profile');
    expect(foundationEvidence?.path).toContain('mode=training_profile');
  });

  it('keeps required current-context blockers in the initial flow', () => {
    for (const reasonCode of ['current_training_context_unknown', 'return_to_running_pathway_not_authored', 'foundation_building_pathway_not_authored', 'current_capacity_not_confirmed']) {
      const blocker = planBlockerForReasonCode(reasonCode);
      expect(blocker?.mode).toBeUndefined();
      expect(blocker?.route).toBe('/onboarding/running');
      expect(blocker?.path).not.toContain('mode=training_profile');
    }
  });

  it('gives each editable blocker a distinct review button and skips duplicate destinations', () => {
    const actions = reviewActionsForPlanBlockers(['insufficient_available_days', 'missing_availability', 'insufficient_preferred_frequency']);
    expect(actions.map(action => action.actionLabel)).toEqual(['Review training days', 'Review preferred frequency']);
    expect(actions.map(action => action.path)).toEqual([
      '/onboarding/availability?returnTo=/plan&part=availability-days&focus=training-days',
      '/onboarding/availability?returnTo=/plan&part=availability-frequency&focus=preferred-training-frequency',
    ]);
    expect(reviewActionsForPlanBlockers(['candidate_persistence_failed'])).toEqual([]);
  });

  it('lets runners resolve a fixed-date placement conflict by reviewing dates or weekdays', () => {
    expect(reviewActionsForPlanBlockers(['fixed_goal_date_conflict']).map(action => action.actionLabel))
      .toEqual(['Review goal date', 'Review training days']);
    expect(planBlockerForReasonCode('fixed_event_beyond_planning_horizon')?.part).toBe('goal-dates');
    expect(planBlockerForReasonCode('onboarding_or_assessment_missing')?.part).toBe('assessment');
  });

  it('selects one primary actionable route without dropping the other explanations', () => {
    const primary = primaryPlanBlockerFor(['weekly_running_below_candidate_entry', 'current_capacity_not_confirmed']);
    expect(primary).toMatchObject({ reasonCode: 'current_capacity_not_confirmed', focus: 'running-evidence-confirmation' });
    expect(planBlockerForReasonCode('weekly_running_below_candidate_entry')?.explanation).toContain('weekly running');
  });
});
