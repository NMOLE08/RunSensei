import type { FitnessAssessmentDraft } from '@/domain/assessment/types';
import { isDateOnly } from '@/domain/calendar/dateOnly';
import { formatLocalDateOnly } from './dateOnly';
import type { OnboardingQuestionPart } from './questionFlow';

type StepValidation = { error?: string; emptyAction?: string };

function validNumber(value: string, minimum: number, integer = false) {
  const text = value.trim();
  const number = Number(text);
  return /^\d+(?:\.\d+)?$/.test(text) && Number.isFinite(number)
    && number >= minimum && (!integer || Number.isInteger(number));
}

export function hasPerformanceDetails(draft: FitnessAssessmentDraft) {
  return [draft.performanceDistanceMeters, draft.performanceSeconds, draft.performanceDate].some(value => value.trim());
}

export function validateTrainingProfileStep(
  draft: FitnessAssessmentDraft,
  part: OnboardingQuestionPart,
  { focused = false, focus, today = formatLocalDateOnly(new Date()) }: { focused?: boolean; focus?: string; today?: string } = {},
): StepValidation {
  const pastDate = (date: string) => isDateOnly(date) && date <= today;

  switch (part) {
    case 'running-history': {
      if (!focused && !draft.weeklyMinutes.trim() && !draft.weeklyDistance.trim()) return { emptyAction: 'No recent running history' };
      if (!validNumber(draft.weeklyMinutes, 0, true) || !validNumber(draft.weeklyDistance, 0)) {
        return { error: 'Enter both your weekly running minutes and distance. Use 0 for both if you didn’t run.' };
      }
      if ((Number(draft.weeklyMinutes) === 0) !== (Number(draft.weeklyDistance) === 0)) {
        return { error: 'Enter a positive value for both weekly minutes and distance, or enter 0 for both.' };
      }
      return {};
    }
    case 'running-capacity': {
      if (focused && focus === 'comfortable-running-minutes') {
        return validNumber(draft.comfortableRunMinutes, 0, true) ? {} : { error: 'Enter your comfortable running time in whole minutes. Use 0 if you aren’t running continuously yet.' };
      }
      const hasSession = Boolean(draft.longestSessionMinutes.trim() || draft.longestSessionDate.trim());
      if (!hasSession && !draft.comfortableRunMinutes.trim() && !focused) return { emptyAction: 'No recent endurance details' };
      if ((hasSession || focused) && (!validNumber(draft.longestSessionMinutes, 1, true) || !pastDate(draft.longestSessionDate))) {
        return { error: 'Enter the duration of your longest recent session and choose a date no later than today.' };
      }
      if ((!focused || !focus) && !validNumber(draft.comfortableRunMinutes, 0, true)) {
        return { error: 'Enter your comfortable running time in whole minutes. Use 0 if you aren’t running continuously yet.' };
      }
      return {};
    }
    case 'goal-target':
      return draft.goalFocus === 'target_time' && !validNumber(draft.targetTimeSeconds, 1, true)
        ? { error: 'Enter your target finish time in whole seconds, or choose No target time.' }
        : {};
    case 'goal-preferences':
      try {
        if (!draft.timezone.trim()) return { error: 'Enter a training timezone, such as Asia/Kolkata.' };
        new Intl.DateTimeFormat('en', { timeZone: draft.timezone });
        return {};
      } catch {
        return { error: 'Enter a valid training timezone, such as Asia/Kolkata.' };
      }
    case 'running-profile-context':
      if (draft.observedWeeklyRunFrequency === 'unknown' || draft.runningConsistency === 'unknown') {
        return { error: 'Choose how often and how consistently you run. If you aren’t running, select 0 days and Not currently running.' };
      }
      return validNumber(draft.historyDays, 1, true) ? {} : { error: 'Enter the number of days covered by your recent running history.' };
    case 'running-profile-capacity':
      if (!draft.longestSessionDistance.trim() && !focused) return { emptyAction: 'No distance to add' };
      return validNumber(draft.longestSessionDistance, 0) && Number(draft.longestSessionDistance) > 0 ? {} : { error: 'Enter a positive distance for your longest recent session.' };
    case 'running-effort':
      if (draft.runningStyle !== 'unknown') return {};
      if (draft.easyRunTalkTest === 'not_sure_or_not_applicable' && draft.usualComfortableRunEffort === 'not_sure_or_not_applicable') {
        return { emptyAction: 'No recent runs to describe' };
      }
      return { error: 'Choose how you usually complete your runs to go with the effort details you entered.' };
    case 'performance-details':
      if (!hasPerformanceDetails(draft) && !focused) return { emptyAction: 'No recent result' };
      return validNumber(draft.performanceDistanceMeters, 1, true) && validNumber(draft.performanceSeconds, 1, true) && pastDate(draft.performanceDate)
        ? {} : { error: 'Enter the completed distance, finish time and a date no later than today. Clear the fields if you don’t have a result to add.' };
    case 'performance-context':
      return draft.performanceKind === 'unknown' || draft.performanceEffort === 'unknown' || draft.performanceQuality === 'unknown'
        ? { error: 'Choose the type of effort, how hard it felt and how confidently it was measured.' } : {};
    case 'availability-preferred':
      return draft.preferredLongDay !== null && !draft.trainingDays.includes(draft.preferredLongDay)
        ? { error: 'Choose a day you can train or select No preference.' } : {};
    case 'availability-unavailable':
      if (!draft.unavailableDates.trim()) return focused ? {} : { emptyAction: 'No dates to avoid' };
      return draft.unavailableDates.split(',').every(date => isDateOnly(date.trim()))
        ? {} : { error: 'Choose dates from the calendar or enter valid dates as YYYY-MM-DD, separated by commas.' };
    case 'foundation-settings':
      if (draft.foundationFrequency === null) return focused ? { error: 'Choose a weekly session frequency.' } : { emptyAction: 'Skip research settings' };
      if (!draft.foundationEvidenceConfirmedAt || (draft.currentTrainingStatus === 'returning_after_break' && !draft.foundationPostBreakConfirmed)) {
        return { error: 'Confirm the running evidence requested on this screen to save these research settings.' };
      }
      return {};
    default:
      return {};
  }
}
