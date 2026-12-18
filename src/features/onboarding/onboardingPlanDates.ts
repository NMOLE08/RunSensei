import { generateEventDistanceCandidate } from '@/application/eventDistanceCandidate';
import { generateCurrentHalfMarathonEventCandidate } from '@/application/halfMarathonEventCandidate';
import { assessFitness } from '@/domain/assessment/assessFitness';
import { requiresCurrentTrainingContext } from '@/domain/assessment/onboardingRequirements';
import type { FitnessAssessmentDraft } from '@/domain/assessment/types';
import { isDateOnly } from '@/domain/calendar/dateOnly';
import { weekday } from '@/domain/calendar/operations';
import { inclusivePlanWeeks, MAX_ACTIVATABLE_PLAN_WEEKS, requiredDynamicTrainingDays } from '@/domain/coaching/workloadEngine';
import { nextMondayOnOrAfter } from '@/domain/planning/runnerConstraints';
import { formatLocalDateOnly } from './dateOnly';

type DateIssue = { field: 'date' | 'weekdays'; message: string };

export function onboardingPlanDateIssue(
  draft: FitnessAssessmentDraft,
  checkSchedule: boolean,
  now = new Date(),
): DateIssue | null {
  if (!requiresCurrentTrainingContext(draft) || !draft.goalDateFixed || !isDateOnly(draft.planStartDate) || !isDateOnly(draft.goalDate)) return null;
  const localToday = formatLocalDateOnly(now);
  const anchor = nextMondayOnOrAfter(draft.planStartDate);
  if (draft.goalDate <= localToday || draft.goalDate < anchor) {
    return { field: 'date', message: 'Choose a future event date on or after the first Monday of your plan, or turn off the fixed event date.' };
  }
  if (inclusivePlanWeeks(anchor, draft.goalDate) > MAX_ACTIVATABLE_PLAN_WEEKS) {
    return { field: 'date', message: `Choose an event within ${MAX_ACTIVATABLE_PLAN_WEEKS} weeks of the plan start, or turn off the fixed event date.` };
  }
  if (!checkSchedule || draft.trainingObjective === 'unknown') return null;

  // Keep health review available. Calendar feedback should never ask a runner
  // to edit their health answers in order to finish setup.
  if (draft.healthConcern || draft.interruption === 'health_related' || draft.interruptionReason === 'illness_or_injury') return null;
  const eventDay = weekday(draft.goalDate);
  const required = requiredDynamicTrainingDays(draft.trainingObjective);
  const earlierDays = new Set(draft.trainingDays.filter(day => day < eventDay));
  if (new Set(draft.trainingDays).size < required) return null;
  if (!draft.trainingDays.includes(eventDay) || earlierDays.size < required - 1) {
    return {
      field: 'weekdays',
      message: `Choose the event weekday plus at least ${required - 1} available ${required === 2 ? 'day' : 'days'} earlier in the same week, or edit the event date.`,
    };
  }

  // Use the same projection as Plan so optional saved evidence can change the
  // required preparation time without duplicating the duration calculation here.
  const assessment = assessFitness(draft, now.toISOString());
  if (assessment.code === 'goal_date_incompatible') {
    return { field: 'date', message: 'Choose a later event date, or turn off the fixed event date.' };
  }
  if (assessment.code !== 'eligible_for_policy_selection') return null;
  const candidate = draft.goal === 'half_marathon'
    ? generateCurrentHalfMarathonEventCandidate({
      ownerId: draft.ownerId, draft, assessment, activeSnapshot: null, pathwayIntent: null,
    }, localToday)
    : generateEventDistanceCandidate(draft, assessment, { easyBuildProgression: 'eight_percent' });
  if (candidate?.kind !== 'blocked') return null;
  if (candidate.reasonCodes.includes('insufficient_lead_time')) {
    return { field: 'date', message: 'The event is too soon for your projected training plan. Choose a later date or turn off the fixed event date.' };
  }
  if (candidate.reasonCodes.includes('fixed_goal_date_conflict') || candidate.reasonCodes.includes('unavailable_date')) {
    return { field: 'weekdays', message: 'Your available days and unavailable dates do not fit this event schedule. Change your days or edit the event date.' };
  }
  return null;
}
