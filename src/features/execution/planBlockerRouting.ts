import type { OnboardingStep } from '@/domain/assessment/onboardingRequirements';
import type { OnboardingFlowMode, OnboardingQuestionPart } from '@/features/onboarding/questionFlow';

export type PlanBlockerRoute = Readonly<{
  explanation: string;
  actionLabel: string;
  route: `/onboarding/${OnboardingStep}`;
  part: OnboardingQuestionPart;
  focus: string;
  mode?: OnboardingFlowMode;
}>;

export type PlanBlocker = PlanBlockerRoute & Readonly<{
  reasonCode: string;
  path: string;
}>;

export type EventPlanGoalFamily = '5k' | '10k' | 'half_marathon' | 'marathon';

const entryRequirements: Record<EventPlanGoalFamily, Readonly<{ label: string; weekly: number; longest: number; comfortable: number }>> = {
  '5k': { label: '5K', weekly: 60, longest: 20, comfortable: 20 },
  '10k': { label: '10K', weekly: 120, longest: 40, comfortable: 30 },
  half_marathon: { label: '21K', weekly: 90, longest: 40, comfortable: 20 },
  marathon: { label: '42K', weekly: 180, longest: 40, comfortable: 40 },
};

/**
 * Candidate reason codes shared by the event-distance and half-marathon plan
 * cards. Each entry points at the exact onboarding question that can change the
 * saved fact; it never bypasses a policy threshold or rewrites evidence.
 */
const blockerRoutes = {
  weekly_running_below_candidate_entry: {
    explanation: 'Your recent weekly running is below this programme’s entry requirement.',
    actionLabel: 'Review weekly running',
    route: '/onboarding/running', part: 'running-history', focus: 'weekly-running', mode: 'training_profile',
  },
  below_minimum_weekly_minutes: {
    explanation: 'Your recent weekly running is below this programme’s entry requirement.',
    actionLabel: 'Review weekly running',
    route: '/onboarding/running', part: 'running-history', focus: 'weekly-running', mode: 'training_profile',
  },
  current_capacity_not_confirmed: {
    explanation: 'Confirm that the running facts you entered describe what you can repeat today.',
    actionLabel: 'Confirm current capacity',
    route: '/onboarding/running', part: 'running-evidence', focus: 'running-evidence-confirmation',
  },
  current_capacity_facts_incomplete: {
    explanation: 'Add the current running facts needed to compare this preparation pathway.',
    actionLabel: 'Review current capacity',
    route: '/onboarding/running', part: 'running-capacity', focus: 'comfortable-running-minutes', mode: 'training_profile',
  },
  longest_session_below_candidate_entry: {
    explanation: 'Your recent longest session is below this programme’s entry requirement.',
    actionLabel: 'Review longest session',
    route: '/onboarding/running', part: 'running-capacity', focus: 'longest-session-minutes', mode: 'training_profile',
  },
  comfortable_running_below_candidate_entry: {
    explanation: 'Your comfortable continuous-running evidence is below this programme’s entry requirement.',
    actionLabel: 'Review comfortable running',
    route: '/onboarding/running', part: 'running-capacity', focus: 'comfortable-running-minutes', mode: 'training_profile',
  },
  insufficient_training_days: {
    explanation: 'Choose enough genuinely available training days for this programme.',
    actionLabel: 'Review training days',
    route: '/onboarding/availability', part: 'availability-days', focus: 'training-days',
  },
  insufficient_available_days: {
    explanation: 'Choose enough genuinely available training days for this programme.',
    actionLabel: 'Review training days',
    route: '/onboarding/availability', part: 'availability-days', focus: 'training-days',
  },
  insufficient_preferred_frequency: {
    explanation: 'Your preferred weekly frequency is lower than the number of required sessions.',
    actionLabel: 'Review preferred frequency',
    route: '/onboarding/availability', part: 'availability-frequency', focus: 'preferred-training-frequency',
  },
  four_training_days_required: {
    explanation: 'This programme requires at least four available training days.',
    actionLabel: 'Review training days',
    route: '/onboarding/availability', part: 'availability-days', focus: 'training-days',
  },
  missing_availability: {
    explanation: 'Choose the weekdays you can genuinely use for training.',
    actionLabel: 'Review training days',
    route: '/onboarding/availability', part: 'availability-days', focus: 'training-days',
  },
  foundation_frequency_required: {
    explanation: 'Choose whether the draft foundation block should use two or three sessions each week.',
    actionLabel: 'Choose weekly training frequency',
    route: '/onboarding/goal', part: 'foundation-settings', focus: 'foundation-frequency', mode: 'training_profile',
  },
  foundation_frequency_policy_gap: {
    explanation: 'The selected foundation frequency is not supported by the current draft policy. Choose two or three sessions per week.',
    actionLabel: 'Choose weekly training frequency',
    route: '/onboarding/goal', part: 'foundation-settings', focus: 'foundation-frequency', mode: 'training_profile',
  },
  training_objective_required: {
    explanation: 'Choose whether you are training to finish or to improve performance before this programme can be compared.',
    actionLabel: 'Review training objective',
    route: '/onboarding/goal', part: 'goal-intent', focus: 'training-objective',
  },
  finish_objective_required: {
    explanation: 'This authored programme currently supports completing the event. Performance and target-time variants still need separate authored policies.',
    actionLabel: 'Review training objective',
    route: '/onboarding/goal', part: 'goal-intent', focus: 'training-objective',
  },
  half_marathon_objective_not_authored: {
    explanation: 'The authored half-marathon research schedule supports Finish only. A performance or target-time half-marathon programme has not been authored.',
    actionLabel: 'Review training objective',
    route: '/onboarding/goal', part: 'goal-intent', focus: 'training-objective',
  },
  goal_date_infeasible: {
    explanation: 'The fixed goal date is too soon for the available 14- or 16-week half-marathon draft programme.',
    actionLabel: 'Review goal date',
    route: '/onboarding/goal', part: 'goal-dates', focus: 'goal-date',
  },
  unsupported_preparation_duration: {
    explanation: 'The fixed goal date does not match the available 14- or 16-week half-marathon draft programmes. No date-extension or compression rule is authored.',
    actionLabel: 'Review goal date',
    route: '/onboarding/goal', part: 'goal-dates', focus: 'goal-date',
  },
  fixed_goal_date_conflict: {
    explanation: 'Your event must fall on an available day, with enough training days before it that week.',
    actionLabel: 'Review goal date',
    route: '/onboarding/goal', part: 'goal-dates', focus: 'goal-date',
  },
  invalid_goal_date: {
    explanation: 'Choose a valid fixed event date, or turn off the fixed-date option.',
    actionLabel: 'Review goal date',
    route: '/onboarding/goal', part: 'goal-dates', focus: 'goal-date',
  },
  unavailable_date: {
    explanation: 'One or more unavailable dates leave too few training slots in a week. Review your date exceptions or add available weekdays.',
    actionLabel: 'Review unavailable dates',
    route: '/onboarding/availability', part: 'availability-unavailable', focus: 'unavailable-dates', mode: 'training_profile',
  },
  assessment_goal_date_incompatible: {
    explanation: 'Choose a future event date, or turn off the fixed event date.',
    actionLabel: 'Review goal date',
    route: '/onboarding/goal', part: 'goal-dates', focus: 'goal-date',
  },
  fixed_event_beyond_planning_horizon: {
    explanation: 'The event date is beyond the supported planning horizon. Choose a closer date or use a flexible goal.',
    actionLabel: 'Review goal date',
    route: '/onboarding/goal', part: 'goal-dates', focus: 'goal-date',
  },
  insufficient_lead_time: {
    explanation: 'The fixed event date does not leave enough lead time for the available preparation programme.',
    actionLabel: 'Review goal date',
    route: '/onboarding/goal', part: 'goal-dates', focus: 'goal-date',
  },
  current_training_required: {
    explanation: 'Tell Torto whether you are currently training before this event programme can be selected.',
    actionLabel: 'Choose your current training status',
    route: '/onboarding/running', part: 'running-context', focus: 'current-training-context',
  },
  current_training_context_unknown: {
    explanation: 'Tell us whether you are currently training, returning after a break, or starting for the first time.',
    actionLabel: 'Choose your current training status',
    route: '/onboarding/running', part: 'running-context', focus: 'current-training-context',
  },
  recent_interruption_required: {
    explanation: 'Choose the answer that best describes any recent interruption.',
    actionLabel: 'Review recent interruption',
    route: '/onboarding/running', part: 'running-interruption', focus: 'recent-interruption',
  },
  interruption_requires_review: {
    explanation: 'A reported interruption needs review before a draft programme can be compared.',
    actionLabel: 'Review recent interruption',
    route: '/onboarding/running', part: 'running-interruption', focus: 'recent-interruption',
  },
  health_review_required: {
    explanation: 'Health or injury-related information needs the separate review pathway before any draft preparation can be compared.',
    actionLabel: 'Review health information',
    route: '/onboarding/running', part: 'running-interruption', focus: 'health-concern',
  },
  health_hold: {
    explanation: 'A reported health concern blocks this programme until the separate review pathway is complete.',
    actionLabel: 'Review health information',
    route: '/onboarding/running', part: 'running-interruption', focus: 'health-concern',
  },
  assessment_health_hold: {
    explanation: 'A reported health concern blocks this programme until the separate review pathway is complete.',
    actionLabel: 'Review health information',
    route: '/onboarding/running', part: 'running-interruption', focus: 'health-concern',
  },
  return_to_running_pathway_not_authored: {
    explanation: 'Your past running is still recorded. A return-to-running prescription has not been authored for this draft system yet.',
    actionLabel: 'Review current training status',
    route: '/onboarding/running', part: 'running-context', focus: 'current-training-context',
  },
  foundation_building_pathway_not_authored: {
    explanation: 'A first-time foundation prescription has not been authored for this draft system yet.',
    actionLabel: 'Review current training status',
    route: '/onboarding/running', part: 'running-context', focus: 'current-training-context',
  },
  requires_foundation_phase: {
    explanation: 'Your current running is below the draft race-preparation entry requirement. Review and truthfully confirm your current running facts.',
    actionLabel: 'Review current capacity',
    route: '/onboarding/running', part: 'running-evidence', focus: 'running-evidence-confirmation',
  },
  current_foundation_evidence_required: {
    explanation: 'Confirm that the current running and walking details describe what you can repeat today before comparing a foundation programme.',
    actionLabel: 'Confirm foundation evidence',
    route: '/onboarding/goal', part: 'foundation-settings', focus: 'foundation-frequency', mode: 'training_profile',
  },
  missing_weekly_evidence_confirmation: {
    explanation: 'Confirm that your weekly running information is current. This does not change the recorded date of your longest session.',
    actionLabel: 'Confirm weekly evidence',
    route: '/onboarding/running', part: 'running-evidence', focus: 'running-evidence-confirmation',
  },
  outdated_evidence: {
    explanation: 'Your recent running evidence is outside the draft policy’s recency window. Update it before comparing a programme.',
    actionLabel: 'Review running evidence',
    route: '/onboarding/running', part: 'running-evidence', focus: 'running-evidence-confirmation',
  },
  conflicting_evidence: {
    explanation: 'Saved sources disagree. Resolve the conflicting running evidence before comparing a programme.',
    actionLabel: 'Review running evidence',
    route: '/onboarding/running', part: 'running-history', focus: 'weekly-running', mode: 'training_profile',
  },
  two_day_half_marathon_policy_not_authored: {
    explanation: 'Your two-day availability is valid, but no half-marathon two-day draft policy has been authored.',
    actionLabel: 'Review training days',
    route: '/onboarding/availability', part: 'availability-days', focus: 'training-days',
  },
  session_exceeds_time_limit: {
    explanation: 'At least one authored session exceeds the confirmed time on its scheduled day.',
    actionLabel: 'Review available time',
    route: '/onboarding/availability', part: 'availability-preferred', focus: 'available-minutes', mode: 'training_profile',
  },
  draft_entry_workload_not_supported: {
    explanation: 'The saved evidence does not match a currently authored half-marathon draft starting band.',
    actionLabel: 'Review current capacity',
    route: '/onboarding/running', part: 'running-capacity', focus: 'comfortable-running-minutes', mode: 'training_profile',
  },
  invalid_plan_start_date: {
    explanation: 'Choose a valid plan start date before comparing a programme.',
    actionLabel: 'Review plan start date',
    route: '/onboarding/goal', part: 'goal-dates', focus: 'plan-start-date',
  },
  invalid_start_date: {
    explanation: 'Choose a valid plan start date before comparing a programme.',
    actionLabel: 'Review plan start date',
    route: '/onboarding/goal', part: 'goal-dates', focus: 'plan-start-date',
  },
  invalid_fixed_event_date: {
    explanation: 'Choose a valid fixed event date, or turn off the fixed-date option.',
    actionLabel: 'Review goal date',
    route: '/onboarding/goal', part: 'goal-dates', focus: 'goal-date',
  },
  goal_not_half_marathon: {
    explanation: 'This preview is available only when the saved goal is a half marathon.',
    actionLabel: 'Review your goal',
    route: '/onboarding/goal', part: 'goal-choice', focus: 'goal',
  },
  goal_not_supported: {
    explanation: 'This goal does not have a matching authored programme.',
    actionLabel: 'Review your goal',
    route: '/onboarding/goal', part: 'goal-choice', focus: 'goal',
  },
  no_explicit_pathway_for_experience: {
    explanation: 'Choose the first-5K experience that matches your running history so a supported pathway can be selected.',
    actionLabel: 'Review first-5K experience',
    route: '/onboarding/running', part: 'first5-check', focus: 'first-5k-experience',
  },
  assessment_outdated: {
    explanation: 'Your saved answers changed after the last starting-point review. Review them again to create a current assessment.',
    actionLabel: 'Review starting point',
    route: '/onboarding/assessment', part: 'assessment', focus: 'assessment',
  },
  onboarding_or_assessment_missing: {
    explanation: 'Your starting-point assessment is missing on this device. Review your saved answers to create one.',
    actionLabel: 'Review starting point',
    route: '/onboarding/assessment', part: 'assessment', focus: 'assessment',
  },
  assessment_missing_or_outdated: {
    explanation: 'Review your saved starting point so the plan uses the current answers.',
    actionLabel: 'Review starting point',
    route: '/onboarding/assessment', part: 'assessment', focus: 'assessment',
  },
  assessment_assessment_outdated: {
    explanation: 'Your saved answers changed after assessment. Review your starting point again.',
    actionLabel: 'Review starting point',
    route: '/onboarding/assessment', part: 'assessment', focus: 'assessment',
  },
  assessment_insufficient_information: {
    explanation: 'Some required runner evidence is missing. Review the exact items listed.',
    actionLabel: 'Review starting point',
    route: '/onboarding/assessment', part: 'assessment', focus: 'assessment',
  },
  required_baseline_evidence_missing: {
    explanation: 'Recent weekly running, longest-session, and comfortable-running evidence are required.',
    actionLabel: 'Review running evidence',
    route: '/onboarding/running', part: 'running-capacity', focus: 'comfortable-running-minutes', mode: 'training_profile',
  },
  insufficient_evidence: {
    explanation: 'There is not enough current evidence to calculate this draft programme.',
    actionLabel: 'Review running evidence',
    route: '/onboarding/running', part: 'running-capacity', focus: 'comfortable-running-minutes', mode: 'training_profile',
  },
} satisfies Record<string, PlanBlockerRoute>;

const priority = [
  'current_capacity_not_confirmed',
  'current_capacity_facts_incomplete',
  'weekly_running_below_candidate_entry',
  'below_minimum_weekly_minutes',
  'longest_session_below_candidate_entry',
  'comfortable_running_below_candidate_entry',
  'insufficient_training_days',
  'insufficient_available_days',
  'insufficient_preferred_frequency',
  'four_training_days_required',
  'missing_availability',
  'training_objective_required',
  'half_marathon_objective_not_authored',
  'foundation_frequency_required',
  'foundation_frequency_policy_gap',
  'goal_date_infeasible',
  'unsupported_preparation_duration',
  'fixed_goal_date_conflict',
  'unavailable_date',
  'invalid_goal_date',
  'insufficient_lead_time',
  'assessment_goal_date_incompatible',
  'fixed_event_beyond_planning_horizon',
  'current_training_required',
  'current_training_context_unknown',
  'recent_interruption_required',
  'interruption_requires_review',
  'health_review_required',
  'health_hold',
  'assessment_health_hold',
  'return_to_running_pathway_not_authored',
  'foundation_building_pathway_not_authored',
  'requires_foundation_phase',
  'current_foundation_evidence_required',
  'missing_weekly_evidence_confirmation',
  'outdated_evidence',
  'conflicting_evidence',
  'two_day_half_marathon_policy_not_authored',
  'session_exceeds_time_limit',
  'draft_entry_workload_not_supported',
  'invalid_plan_start_date',
  'invalid_start_date',
  'invalid_fixed_event_date',
  'goal_not_half_marathon',
  'goal_not_supported',
  'no_explicit_pathway_for_experience',
  'assessment_outdated',
  'assessment_missing_or_outdated',
  'onboarding_or_assessment_missing',
  'assessment_insufficient_information',
  'required_baseline_evidence_missing',
  'insufficient_evidence',
] as const;

export function onboardingPath(value: Pick<PlanBlockerRoute, 'route' | 'part' | 'focus' | 'mode'>): string {
  const mode = value.mode === 'training_profile' ? '&mode=training_profile' : '';
  return `${value.route}?returnTo=/plan&part=${encodeURIComponent(value.part)}&focus=${encodeURIComponent(value.focus)}${mode}`;
}

export function planBlockerForReasonCode(reasonCode: string): PlanBlocker | null {
  const entry = (blockerRoutes as Record<string, PlanBlockerRoute>)[reasonCode];
  return entry ? { reasonCode, ...entry, path: onboardingPath(entry) } : null;
}

/** Adds the actual authored entry threshold without encouraging false answers. */
export function planBlockerExplanation(reasonCode: string, goalFamily: EventPlanGoalFamily): string | null {
  const requirement = entryRequirements[goalFamily];
  if (reasonCode === 'weekly_running_below_candidate_entry') return `The ${requirement.label} pathway requires at least ${requirement.weekly} recent weekly running minutes. Update this only if your truthful current running has changed.`;
  if (reasonCode === 'longest_session_below_candidate_entry') return `The ${requirement.label} pathway requires a recent longest session of at least ${requirement.longest} minutes. Update this only if your truthful current capacity has changed.`;
  if (reasonCode === 'comfortable_running_below_candidate_entry') return `The ${requirement.label} pathway requires at least ${requirement.comfortable} minutes of comfortable continuous running. Update this only if your truthful current capacity has changed.`;
  return planBlockerForReasonCode(reasonCode)?.explanation ?? null;
}

/** Selects one actionable route while keeping every reason's explanation visible. */
export function primaryPlanBlockerFor(reasonCodes: readonly string[]): PlanBlocker | null {
  for (const code of priority) {
    if (reasonCodes.includes(code)) {
      const mapped = planBlockerForReasonCode(code);
      if (mapped) return mapped;
    }
  }
  for (const code of reasonCodes) {
    const mapped = planBlockerForReasonCode(code);
    if (mapped) return mapped;
  }
  return null;
}


export function reviewActionsForPlanBlockers(reasonCodes: readonly string[]): PlanBlocker[] {
  const primary = primaryPlanBlockerFor(reasonCodes);
  if (!primary) return [];
  const actions = new Map([[primary.path, primary]]);
  for (const code of reasonCodes) {
    const action = planBlockerForReasonCode(code);
    if (action && !actions.has(action.path)) actions.set(action.path, action);
    if (code === 'fixed_goal_date_conflict' || code === 'unavailable_date') {
      const weekdays = planBlockerForReasonCode('insufficient_available_days')!;
      if (!actions.has(weekdays.path)) actions.set(weekdays.path, weekdays);
    }
  }
  return [...actions.values()];
}
