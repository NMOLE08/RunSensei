import type { FitnessAssessmentDraft } from '@/domain/assessment/types';
import { weekdayNames } from '@/domain/onboarding/types';
import { dateFromDateOnly, isDateOnly } from './dateOnly';
import type { OnboardingQuestionPart, OnboardingQuestionScreen } from './questionFlow';

const chapters = {
  goal: 'Your goal',
  running: 'Your story',
  performance: 'Your progress',
  availability: 'Your week',
  assessment: 'Review',
  coach: 'Your team',
};

const actions: Partial<Record<OnboardingQuestionPart, string>> = {
  'goal-choice': 'This is my goal',
  'goal-intent': 'Choose my start date',
  'goal-dates': 'Set my start date',
  'availability-frequency': 'Choose my days',
  'availability-days': 'Review my choices',
};

export function journeyHeader(screen: OnboardingQuestionScreen, draft: FitnessAssessmentDraft) {
  const habit = draft.goal === 'habit';
  const chapter = chapters[screen.routeStep];
  const action = actions[screen.id] ?? 'Continue';
  let { title, description } = screen;
  if (screen.id === 'running-interruption' && draft.currentTrainingStatus === 'first_time_runner') {
    title = 'Before you begin';
    description = 'Have you had any time away from exercise recently? Choose what fits your experience.';
  }
  if (screen.id === 'availability-days' && !habit && draft.trainingObjective !== 'unknown') {
    const sessions = draft.trainingObjective === 'finish' ? 'two' : 'three';
    description = `Choose at least ${sessions} days. Extra days give us more ways to fit training in.`;
  }
  if (screen.id === 'goal-intent' && draft.goal !== 'habit') {
    const distance = { '5k': '5K', '10k': '10K', half_marathon: 'half marathon', marathon: 'marathon' }[draft.goal];
    description = `Think about the moment you finish your ${distance}. What matters most?`;
  }
  if (screen.id === 'availability-frequency' && !habit) {
    description =
      draft.trainingObjective === 'improve_performance'
        ? 'A performance plan takes three sessions a week. Check that this fits your routine.'
        : 'Finish plans include two sessions a week. How often would you like to train?';
  }
  if (screen.id === 'coach' && habit)
    description = 'Tap to hear each introduction. Choose the voice you’d like to hear on your runs.';
  return { chapter, action, title, description };
}

export function displayDate(value: string) {
  return isDateOnly(value)
    ? dateFromDateOnly(value).toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : value;
}

export function reviewAnswers(draft: FitnessAssessmentDraft) {
  const days = weekdayNames.filter((_, day) => draft.trainingDays.includes(day)).map((day) => day.slice(0, 3));
  const goal = {
    habit: 'Build a running habit',
    '5k': '5K',
    '10k': '10K',
    half_marathon: 'Half marathon',
    marathon: 'Marathon',
  }[draft.goal];
  const objective =
    draft.trainingObjective === 'finish'
      ? draft.goal === 'habit'
        ? 'Finish my runs'
        : 'Cross the finish line'
      : draft.trainingObjective === 'improve_performance'
        ? draft.goal === 'habit'
          ? 'Get faster'
          : 'Improve my time'
        : 'Choose an objective';
  const running = {
    currently_training: 'Running now',
    returning_after_break: 'Returning after a break',
    first_time_runner: 'New to running',
    unknown: 'Not specified',
  }[draft.currentTrainingStatus];
  const pause = {
    none: 'No recent break',
    under_1_week: 'Less than a week',
    one_to_four_weeks: 'One to four weeks',
    over_four_weeks: 'Over four weeks',
    health_related: 'Health-related break',
    unknown: 'Not specified',
  }[draft.interruption];
  const rows: { id: OnboardingQuestionPart; label: string; value: string }[] = [
    { id: 'goal-choice', label: 'Goal', value: goal },
    { id: 'goal-intent', label: 'Focus', value: objective },
    {
      id: 'goal-dates',
      label: draft.goalDateFixed ? 'Start and event dates' : 'Start date',
      value:
        (displayDate(draft.planStartDate) || 'Choose a date') +
        (draft.goalDateFixed ? ' · ' + (displayDate(draft.goalDate) || 'Choose event date') : ''),
    },
    { id: 'running-context', label: 'Running today', value: running },
    {
      id: 'running-interruption',
      label: 'Recent break',
      value: pause + (draft.healthConcern ? ' · Health concern noted' : ''),
    },
    {
      id: 'availability-frequency',
      label: 'Weekly preference',
      value:
        draft.preferredTrainingFrequency === 'unknown'
          ? 'No preference'
          : (draft.preferredTrainingFrequency === '5_plus' ? '5+' : draft.preferredTrainingFrequency) + ' days',
    },
    { id: 'availability-days', label: 'Available days', value: days.join(', ') || 'Choose days' },
  ];
  return { objective, rows };
}
