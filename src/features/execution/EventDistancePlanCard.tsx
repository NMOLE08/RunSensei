import { useMemo, type ReactNode } from 'react';
import { router, type Href } from 'expo-router';
import { AppText, Button, Card } from '@/design/components';
import type { EventDistanceCandidate } from '@/application/eventDistanceCandidate';
import { ResearchPlanJourney } from './ResearchPlanJourney';
import { planBlockerExplanation, reviewActionsForPlanBlockers } from './planBlockerRouting';
import { presentPolicyResearchPlan } from './researchPlanPresentation';

const reasonCopy: Record<string, string> = {
  finish_objective_required: 'This authored programme currently supports completing the event. Performance and target-time variants still need separate authored policies.',
  current_training_required: 'Tell Torto whether you are currently training before this event programme can be selected.',
  current_capacity_not_confirmed: 'Confirm that your current running details describe what you can repeat today.',
  weekly_running_below_candidate_entry: 'Your recent weekly running is below this programme’s entry requirement.',
  longest_session_below_candidate_entry: 'Your recent longest session is below this programme’s entry requirement.',
  comfortable_running_below_candidate_entry: 'Your comfortable continuous-running evidence is below this programme’s entry requirement.',
  four_training_days_required: 'Choose at least four available training days for this programme.',
  assessment_assessment_outdated: 'Your saved answers changed after assessment. Review your starting point again.',
  assessment_insufficient_information: 'Required assessment information is incomplete.',
  assessment_health_hold: 'A health-related answer requires review before Torto can show this programme.',
  health_hold: 'A health-related answer requires review before Torto can show this programme.',
};

export function EventDistancePlanCard({ value, selectedWeek, onSelectedWeekChange, onRegenerate, leading, primaryAction }: { value: EventDistanceCandidate; selectedWeek: number; onSelectedWeekChange: (week: number, maximumWeek: number) => void; onRegenerate: () => void; leading?: ReactNode; primaryAction?: { label: string; onPress: () => void; disabled?: boolean } }) {
  if (value.kind === 'blocked') return <Blocked value={value} onRegenerate={onRegenerate} />;
  return <Calendar onRegenerate={onRegenerate} value={value} selectedWeek={selectedWeek} onSelectedWeekChange={onSelectedWeekChange} leading={leading} primaryAction={primaryAction} />;
}

function Calendar({ value, selectedWeek, onSelectedWeekChange, leading, primaryAction, onRegenerate }: { onRegenerate: () => void; value: Extract<EventDistanceCandidate, { kind: 'plan' }>; selectedWeek: number; onSelectedWeekChange: (week: number, maximumWeek: number) => void; leading?: ReactNode; primaryAction?: { label: string; onPress: () => void; disabled?: boolean } }) {
  const plan = useMemo(() => presentPolicyResearchPlan({
    id: `${value.policy.id}@${value.policy.version}:${value.weeks[0]?.workouts[0]?.date ?? ''}`,
    kind: value.goalFamily,
    goal: value.goalFamily,
    title: value.title,
    purpose: `A ${value.weeks.length}-week ${value.goalFamily === '5k' ? '5K' : value.goalFamily === '10k' ? '10K' : 'marathon'} programme scheduled from your saved running profile.`,
    policyReference: `${value.policy.id}@${value.policy.version}`,
    weeks: value.weeks.length,
    trainingFrequency: null,
    transition: null,
    workouts: value.weeks.flatMap((week) => week.workouts),
  }), [value]);
  const week = Math.max(1, Math.min(plan.weeks, selectedWeek));
  return <ResearchPlanJourney plan={plan} selectedWeek={week} onWeekChange={(next) => onSelectedWeekChange(next, plan.weeks)} leading={leading} primaryAction={primaryAction} footer={<Button label="Update calendar" tone="quiet" onPress={onRegenerate} />} />;
}

function Blocked({ value, onRegenerate }: { value: Extract<EventDistanceCandidate, { kind: 'blocked' }>; onRegenerate: () => void }) {
  const actions = reviewActionsForPlanBlockers(value.reasonCodes);
  const explanations = [...new Set(value.reasonCodes.map(reason => planBlockerExplanation(reason, value.goalFamily) ?? reasonCopy[reason]).filter(Boolean))];
  return <Card>
    <AppText variant="meta">TRAINING PLAN</AppText>
    <AppText variant="title">Your plan isn’t ready yet</AppText>
    {explanations.length
      ? explanations.map(explanation => <AppText key={explanation}>{explanation}</AppText>)
      : <AppText>Torto couldn’t prepare your calendar. Your answers are saved. Try checking the plan again.</AppText>}
    {actions.map(action => <Button key={action.path} label={action.actionLabel} tone="secondary" onPress={() => router.push(action.path as Href)} />)}
    <Button label="Check plan again" tone="secondary" onPress={onRegenerate} />
  </Card>;
}
