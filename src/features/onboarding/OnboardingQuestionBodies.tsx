import { RoutinePicker } from './RoutinePicker';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Card, Field, BinaryChoice, Choice, Toggle } from './JourneyKit';
import { RaceBib, GoalGrid } from './RaceBib';
import { IntentCards } from './IntentCards';
import { StartDay } from './StartDay';
import { FrequencyCards, DayGrid } from './TrainingWeek';
import { ReviewCard } from './ReviewCard';
import { reviewAnswers } from './journeyPresentation';
import type {
  CurrentTrainingStatus,
  EvidenceQuality,
  First5kExperience,
  FitnessAssessmentDraft,
  FitnessAssessmentResult,
  InterruptionReason,
  InterruptionStatus,
  RunningConsistency,
  RunningStyle,
  TalkTestResponse,
  UsualRunEffort,
} from '@/domain/assessment/types';
import { weekdayNames } from '@/domain/onboarding/types';
import {
  minimumOnboardingTrainingDays,
  requiresCurrentCapacityConfirmation,
  type OnboardingRequirement,
} from '@/domain/assessment/onboardingRequirements';
import { experimental5kPreviewEnabled } from '@/config/experimental5kPreview';
import { GoalPeek } from './GoalPeek';
import { OnboardingDateInput } from './OnboardingDateInput';
import { WeeklyDistanceWheel } from './WeeklyDistanceWheel';
import { onboardingQuestionStyles as styles } from './OnboardingQuestionControls';
import {
  onboardingQuestionBodyGroup,
  supportedFoundationFrequencies,
  type OnboardingQuestionPart,
} from './questionFlow';

export type OnboardingQuestionBodyProps = {
  draft: FitnessAssessmentDraft;
  update: (change: Partial<FitnessAssessmentDraft>) => Promise<void>;
  focus?: string;
  part?: OnboardingQuestionPart;
  onCompleteFirst5?: (change: Partial<FitnessAssessmentDraft>) => void;
  fieldError?: (requirement: OnboardingRequirement) => string | null;
};

function localCalendarDate(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}

export function OnboardingQuestionBody({
  draft,
  update,
  focus,
  part,
  onCompleteFirst5,
  fieldError,
  onReviewEdit,
  result,
  completionMissing,
  onEditMissing,
  onEditCompletionMissing,
}: OnboardingQuestionBodyProps & {
  onReviewEdit?: (id: OnboardingQuestionPart) => void;
  result: FitnessAssessmentResult | null;
  completionMissing: string[];
  onEditMissing: () => void;
  onEditCompletionMissing: () => void;
}) {
  if (!part) return null;
  const group = onboardingQuestionBodyGroup(part);
  if (group === 'running')
    return (
      <Running
        draft={draft}
        update={update}
        focus={focus}
        part={part}
        onCompleteFirst5={onCompleteFirst5}
        fieldError={fieldError}
      />
    );
  if (group === 'performance') return <Performance draft={draft} update={update} part={part} />;
  if (group === 'goal')
    return <Goal draft={draft} update={update} focus={focus} part={part} fieldError={fieldError} />;
  if (group === 'availability')
    return <Availability draft={draft} update={update} focus={focus} part={part} fieldError={fieldError} />;
  if (group === 'assessment') {
    const review = reviewAnswers(draft);
    return (
      <>
        <ReviewCard goal={draft.goal} objective={review.objective} rows={review.rows} onEdit={onReviewEdit} />
        <OnboardingAssessmentResult
          result={result}
          completionMissing={completionMissing}
          onEditMissing={onEditMissing}
          onEditCompletionMissing={onEditCompletionMissing}
        />
      </>
    );
  }
  return null;
}

function Running({
  draft,
  update,
  focus,
  part,
  onCompleteFirst5,
  fieldError = () => null,
}: OnboardingQuestionBodyProps) {
  const [wheelVisible, setWheelVisible] = useState(false);
  const interruptionCopy: Record<InterruptionStatus, string> = {
    none: 'No recent break',
    under_1_week: 'Less than one week away',
    one_to_four_weeks: 'One to four weeks away',
    over_four_weeks: 'More than four weeks away',
    health_related: 'Stopped for a health reason',
    unknown: 'I am not sure yet',
  };
  const currentStatusCopy: Record<CurrentTrainingStatus, string> = {
    currently_training: 'I’m running now',
    returning_after_break: 'I’m coming back after a break',
    first_time_runner: 'I’m new to running',
    unknown: 'I am not sure yet',
  };
  const consistencyCopy: Record<RunningConsistency, string> = {
    established_consistent: 'Established, consistent running',
    occasional: 'Occasional running',
    recently_resumed: 'Recently resumed running',
    currently_inactive: 'Not currently running',
    unknown: 'I am not sure yet',
  };
  const interruptionReasonCopy: Record<InterruptionReason, string> = {
    schedule_or_travel: 'Work, travel, or schedule',
    inconsistent_training: 'Inconsistent training',
    illness_or_injury: 'Illness or injury',
    other: 'Another reason',
    prefer_not_to_say: 'Prefer not to say',
    unknown: 'I am not sure yet',
  };
  if (part === 'running-history') {
    const weeklyRunningError = fieldError('weekly_running_minutes') ?? fieldError('recent_weekly_running');
    return (
      <Card>
        <Field
          autoFocus={focus === 'weekly-running'}
          error={weeklyRunningError}
          keyboardType="number-pad"
          label="Typical weekly running minutes"
          value={draft.weeklyMinutes}
          onChangeText={(weeklyMinutes) => {
            void update({ weeklyMinutes });
          }}
        />
        <Field
          error={fieldError('weekly_running_distance')}
          keyboardType="decimal-pad"
          label={`Typical weekly distance (${draft.weeklyDistanceUnit})`}
          value={draft.weeklyDistance}
          onChangeText={(weeklyDistance) => {
            void update({ weeklyDistance });
          }}
        />
        {draft.weeklyDistanceUnit === 'km' && (
          <Button
            tone="secondary"
            label={wheelVisible ? 'Hide distance wheel' : 'Choose on the distance wheel'}
            onPress={() => setWheelVisible((show) => !show)}
          />
        )}
        {draft.weeklyDistanceUnit === 'km' && wheelVisible && (
          <WeeklyDistanceWheel
            value={draft.weeklyDistance}
            onChange={(weeklyDistance) => {
              void update({ weeklyDistance });
            }}
          />
        )}
        <Choice
          compact
          label="Distance unit"
          display={(v) => (v === 'km' ? 'Kilometres' : 'Miles')}
          options={['km', 'mi'] as const}
          selected={draft.weeklyDistanceUnit}
          onSelect={(weeklyDistanceUnit) => {
            void update({ weeklyDistanceUnit });
          }}
        />
        <AppText style={styles.note}>You can type an exact distance, including decimals.</AppText>
      </Card>
    );
  }
  if (part === 'running-capacity')
    return (
      <Card>
        <Field
          autoFocus={focus === 'longest-session-minutes'}
          error={fieldError('longest_session_minutes')}
          keyboardType="number-pad"
          label="Longest recent run or walk-run (minutes)"
          value={draft.longestSessionMinutes}
          onChangeText={(longestSessionMinutes) => {
            void update({ longestSessionMinutes });
          }}
        />
        <OnboardingDateInput
          error={fieldError('longest_session_date')}
          accessibilityHint="Opens the calendar for the longest recent session."
          label="Date of that session"
          placeholder="Choose the session date"
          value={draft.longestSessionDate}
          onChange={(longestSessionDate) => {
            void update({ longestSessionDate });
          }}
        />
        {Boolean(draft.longestSessionMinutes || draft.longestSessionDate) && (
          <Button
            label="Clear longest session"
            tone="quiet"
            onPress={() => {
              void update({ longestSessionMinutes: '', longestSessionDate: '' });
            }}
          />
        )}
        <Field
          error={fieldError('comfortable_running_minutes')}
          keyboardType="number-pad"
          label="Comfortable continuous running (minutes)"
          value={draft.comfortableRunMinutes}
          onChangeText={(comfortableRunMinutes) => {
            void update({ comfortableRunMinutes });
          }}
        />
      </Card>
    );
  if (part === 'running-context')
    return (
      <>
        <Choice
          error={fieldError('current_training_context')}
          label="Which best describes you now?"
          options={['currently_training', 'returning_after_break', 'first_time_runner'] as CurrentTrainingStatus[]}
          selected={draft.currentTrainingStatus}
          onSelect={(currentTrainingStatus) => {
            void update({ currentTrainingStatus });
          }}
          display={(value) => currentStatusCopy[value]}
        />
        {draft.currentTrainingStatus !== 'unknown' && draft.currentTrainingStatus !== 'first_time_runner' && (
          <OnboardingDateInput
            accessibilityHint="Opens the calendar for the most recent run or walk-run."
            label="Last run or walk-run (optional)"
            placeholder="Choose a date"
            value={draft.lastRunningDate}
            onChange={(lastRunningDate) => {
              void update({ lastRunningDate });
            }}
          />
        )}
        {draft.currentTrainingStatus === 'returning_after_break' && (
          <Choice
            label="Why did you pause?"
            options={
              [
                'schedule_or_travel',
                'inconsistent_training',
                'illness_or_injury',
                'other',
                'prefer_not_to_say',
              ] as InterruptionReason[]
            }
            selected={draft.interruptionReason}
            onSelect={(interruptionReason) => {
              void update({ interruptionReason });
            }}
            display={(value) => interruptionReasonCopy[value]}
          />
        )}
        <AppText style={styles.note}>
          {draft.currentTrainingStatus === 'first_time_runner'
            ? 'Welcome. You don’t need a pace or a finish time to start.'
            : 'Your past runs stay in your history. We’ll focus on what you can do today.'}
        </AppText>
      </>
    );
  if (part === 'running-profile-context')
    return (
      <>
        <RoutinePicker
          selected={draft.observedWeeklyRunFrequency}
          onSelect={(observedWeeklyRunFrequency) => {
            void update({ observedWeeklyRunFrequency });
          }}
        />
        <Choice
          label="How consistently have you been running recently?"
          options={
            ['established_consistent', 'occasional', 'recently_resumed', 'currently_inactive'] as RunningConsistency[]
          }
          selected={draft.runningConsistency}
          onSelect={(runningConsistency) => {
            void update({ runningConsistency });
          }}
          display={(value) => consistencyCopy[value]}
        />
        <Field
          keyboardType="number-pad"
          label="History period (days)"
          value={draft.historyDays}
          onChangeText={(historyDays) => {
            void update({ historyDays });
          }}
        />
      </>
    );
  if (part === 'running-profile-capacity')
    return (
      <Card>
        <Field
          keyboardType="decimal-pad"
          label={`Longest session (${draft.longestSessionDistanceUnit})`}
          value={draft.longestSessionDistance}
          onChangeText={(longestSessionDistance) => {
            void update({ longestSessionDistance });
          }}
        />
        <Choice
          compact
          label="Distance unit"
          display={(v) => (v === 'km' ? 'Kilometres' : 'Miles')}
          options={['km', 'mi'] as const}
          selected={draft.longestSessionDistanceUnit}
          onSelect={(longestSessionDistanceUnit) => {
            void update({ longestSessionDistanceUnit });
          }}
        />
      </Card>
    );
  if (part === 'running-effort')
    return (
      <>
        <Choice
          label="How do you usually complete your runs?"
          options={['continuous', 'run_walk', 'walking_only'] as RunningStyle[]}
          selected={draft.runningStyle}
          onSelect={(runningStyle) => {
            void update({ runningStyle });
          }}
          display={(value) =>
            value === 'continuous'
              ? 'Continuous running'
              : value === 'run_walk'
                ? 'Running and walking intervals'
                : 'Walking only'
          }
        />
        <Choice
          label="During an easy run, how comfortably can you talk?"
          options={
            ['full_sentences', 'short_phrases', 'few_words', 'not_sure_or_not_applicable'] as TalkTestResponse[]
          }
          selected={draft.easyRunTalkTest}
          onSelect={(easyRunTalkTest) => {
            void update({ easyRunTalkTest });
          }}
          display={(value) =>
            value === 'full_sentences'
              ? 'Comfortably in full sentences'
              : value === 'short_phrases'
                ? 'Only short phrases'
                : value === 'few_words'
                  ? 'Only a few words'
                  : 'Not sure / not applicable'
          }
        />
        <Choice
          label="How difficult does your usual comfortable run feel?"
          options={
            ['very_easy', 'comfortable', 'somewhat_hard', 'hard', 'not_sure_or_not_applicable'] as UsualRunEffort[]
          }
          selected={draft.usualComfortableRunEffort}
          onSelect={(usualComfortableRunEffort) => {
            void update({ usualComfortableRunEffort });
          }}
          display={(value) =>
            value === 'very_easy'
              ? 'Very easy'
              : value === 'comfortable'
                ? 'Comfortable'
                : value === 'somewhat_hard'
                  ? 'Somewhat hard'
                  : value === 'hard'
                    ? 'Hard'
                    : 'Not sure / not applicable'
          }
        />
        <Card>
          <AppText style={styles.note}>
            These answers are saved for future effort guidance. Torto does not calculate a pace target from them
            today.
          </AppText>
        </Card>
      </>
    );
  if (part === 'running-evidence') {
    const needsCurrentCapacityConfirmation =
      focus === 'running-evidence-confirmation' || requiresCurrentCapacityConfirmation(draft);
    return (
      <Card style={focus === 'running-evidence-confirmation' ? styles.focusCard : undefined}>
        {needsCurrentCapacityConfirmation && (
          <Toggle
            label="I confirm the weekly, longest-session, and comfortable-running details above describe my current capacity"
            selected={Boolean(draft.currentCapabilityConfirmedAt)}
            onPress={() => {
              void update({
                currentCapabilityConfirmedAt: draft.currentCapabilityConfirmedAt ? '' : localCalendarDate(new Date()),
                weeklyEvidenceConfirmedAt: draft.currentCapabilityConfirmedAt ? '' : localCalendarDate(new Date()),
              });
            }}
          />
        )}
      </Card>
    );
  }
  if (part === 'running-interruption')
    return (
      <>
        <Choice
          label={
            draft.currentTrainingStatus === 'first_time_runner' ? 'Time away from exercise' : 'Time away from running'
          }
          options={
            ['none', 'under_1_week', 'one_to_four_weeks', 'over_four_weeks', 'health_related'] as InterruptionStatus[]
          }
          selected={draft.interruption}
          onSelect={(interruption) => {
            void update({ interruption });
          }}
          display={(value) => interruptionCopy[value]}
        />
        <Toggle
          label="I have pain, illness, or a health concern affecting exercise"
          selected={draft.healthConcern}
          onPress={() => {
            void update({ healthConcern: !draft.healthConcern });
          }}
        />
        {draft.interruptionReason === 'illness_or_injury' && (
          <Choice
            label="You previously reported illness or injury as the reason for your break. Review that answer if it was entered incorrectly."
            options={
              [
                'schedule_or_travel',
                'inconsistent_training',
                'illness_or_injury',
                'other',
                'prefer_not_to_say',
              ] as const
            }
            selected={draft.interruptionReason}
            onSelect={(interruptionReason) => {
              void update({ interruptionReason });
            }}
            display={(value) => interruptionReasonCopy[value]}
          />
        )}
      </>
    );
  return (
    <Card>
      <AppText variant="meta">FIRST 5K PATHWAY CHECK</AppText>
      <AppText style={styles.note}>
        These answers check a draft pathway. They do not provide medical clearance.
      </AppText>
      <BinaryChoice
        label="I am 18 or older"
        selected={draft.adultAgeConfirmed}
        onSelect={(adultAgeConfirmed) => {
          onCompleteFirst5?.({ adultAgeConfirmed });
        }}
      />
      <BinaryChoice
        label="I can comfortably walk for 30 minutes"
        selected={draft.canWalk30MinutesComfortably}
        onSelect={(canWalk30MinutesComfortably) => {
          onCompleteFirst5?.({ canWalk30MinutesComfortably });
        }}
      />
      <Choice
        label="First-5K running experience"
        options={['none_or_limited', 'substantial', 'unknown'] as First5kExperience[]}
        selected={draft.first5kExperience}
        onSelect={(first5kExperience) => {
          onCompleteFirst5?.({ first5kExperience });
        }}
        display={(value) =>
          value === 'none_or_limited'
            ? 'None or limited'
            : value === 'substantial'
              ? 'Established continuous running'
              : 'I am not sure'
        }
      />
    </Card>
  );
}

function Performance({ draft, update, part }: OnboardingQuestionBodyProps) {
  return part === 'performance-details' ? (
    <Card>
      <Field
        keyboardType="number-pad"
        label="Distance in metres"
        value={draft.performanceDistanceMeters}
        onChangeText={(performanceDistanceMeters) => {
          void update({ performanceDistanceMeters });
        }}
      />
      <Field
        keyboardType="number-pad"
        label="Finish time in seconds"
        value={draft.performanceSeconds}
        onChangeText={(performanceSeconds) => {
          void update({ performanceSeconds });
        }}
      />
      <OnboardingDateInput
        accessibilityHint="Opens the calendar for this performance."
        label="Date"
        placeholder="Choose the performance date"
        value={draft.performanceDate}
        onChange={(performanceDate) => {
          void update({ performanceDate });
        }}
      />
      {Boolean(draft.performanceDistanceMeters || draft.performanceSeconds || draft.performanceDate) && (
        <Button
          label="Clear recent result"
          tone="quiet"
          onPress={() => {
            void update({
              performanceDistanceMeters: '',
              performanceSeconds: '',
              performanceDate: '',
              performanceKind: 'unknown',
              performanceEffort: 'unknown',
              performanceQuality: 'unknown',
            });
          }}
        />
      )}
    </Card>
  ) : (
    <>
      <Card>
        <AppText style={styles.note}>
          These details help Torto decide whether your result can inform pace guidance.
        </AppText>
      </Card>
      <Choice
        label="What was it?"
        options={['race', 'time_trial', 'normal_run'] as const}
        selected={draft.performanceKind === 'unknown' ? undefined : draft.performanceKind}
        onSelect={(performanceKind) => {
          void update({ performanceKind });
        }}
      />
      <Choice
        compact
        label="How hard did it feel?"
        options={['easy', 'moderate', 'hard', 'all_out'] as const}
        selected={draft.performanceEffort === 'unknown' ? undefined : draft.performanceEffort}
        onSelect={(performanceEffort) => {
          void update({ performanceEffort });
        }}
      />
      <Choice
        compact
        label="Measurement confidence"
        options={['reliable', 'approximate'] as EvidenceQuality[]}
        selected={draft.performanceQuality}
        onSelect={(performanceQuality) => {
          void update({ performanceQuality });
        }}
      />
    </>
  );
}

function Goal({ draft, update, focus, part, fieldError = () => null }: OnboardingQuestionBodyProps) {
  if (part === 'goal-choice')
    return (
      <>
        <View>
          <GoalPeek coach={draft.coachId} />
          <RaceBib goal={draft.goal} />
        </View>
        <GoalGrid
          goal={draft.goal}
          onSelect={(goal) => {
            void update({ goal });
          }}
        />
        {draft.goal === 'habit' && (
          <AppText style={styles.note}>
            Track your runs at your own pace. For a workout plan, choose a race distance.
          </AppText>
        )}
      </>
    );
  if (part === 'goal-intent')
    return (
      <IntentCards
        selected={draft.trainingObjective}
        habit={draft.goal === 'habit'}
        onSelect={(trainingObjective) => {
          void update({ trainingObjective });
        }}
      />
    );
  if (part === 'goal-target')
    return (
      <>
        <Choice
          label="Would you like to use a target finish time?"
          options={['finish', 'target_time', 'consistency'] as const}
          selected={draft.goalFocus}
          onSelect={(goalFocus) => {
            void update(goalFocus === 'target_time' ? { goalFocus } : { goalFocus, targetTimeSeconds: '' });
          }}
          display={(value) =>
            value === 'finish'
              ? 'No target time'
              : value === 'target_time'
                ? 'Yes, I have a target time'
                : 'Focus on consistency'
          }
        />
        {draft.goalFocus === 'target_time' && (
          <Card>
            <Field
              keyboardType="number-pad"
              label="Target time in seconds"
              value={draft.targetTimeSeconds}
              onChangeText={(targetTimeSeconds) => {
                void update({ targetTimeSeconds });
              }}
            />
            <AppText style={styles.note}>A performance-focused objective does not require a target time.</AppText>
          </Card>
        )}
      </>
    );
  if (part === 'goal-dates')
    return (
      <>
        <StartDay
          value={draft.planStartDate}
          onChange={(planStartDate) => {
            void update({ planStartDate });
          }}
        />
        {draft.goalDateFixed && (
          <>
            <OnboardingDateInput
              accessibilityHint="Opens the calendar for the saved event date."
              label="Event date"
              placeholder="Choose an event date"
              value={draft.goalDate}
              onChange={(goalDate) => {
                void update({ goalDate });
              }}
              error={fieldError('goal_date')}
            />
            <Button
              label="Use a flexible schedule"
              tone="secondary"
              onPress={() => {
                void update({ goalDateFixed: false });
              }}
            />
          </>
        )}
      </>
    );
  if (part === 'goal-preferences')
    return (
      <Card>
        <Choice
          compact
          label="Display units"
          options={['metric', 'imperial'] as const}
          selected={draft.units}
          onSelect={(units) => {
            void update({ units });
          }}
        />
        <Field
          label="Training time zone"
          autoCorrect={false}
          autoCapitalize="none"
          value={draft.timezone}
          onChangeText={(timezone) => {
            void update({ timezone });
          }}
        />
      </Card>
    );
  return (
    <Card style={focus === 'foundation-frequency' ? styles.focusCard : undefined}>
      <AppText variant="label">Research foundation sessions</AppText>
      <AppText>
        Choose how many sessions you would like this draft-only foundation block to schedule. Next, you will choose
        which weekdays are genuinely available.
      </AppText>
      {supportedFoundationFrequencies.map((frequency) => (
        <Button
          key={frequency}
          label={`${draft.foundationFrequency === frequency ? '✓ ' : ''}${frequency} sessions per week`}
          tone="secondary"
          onPress={() => {
            void update({ foundationFrequency: frequency });
          }}
        />
      ))}
      {draft.foundationFrequency !== null && (
        <>
          <Button
            label="Clear research settings"
            tone="quiet"
            onPress={() => {
              void update({
                foundationFrequency: null,
                foundationEvidenceConfirmedAt: '',
                foundationPostBreakConfirmed: false,
              });
            }}
          />
          <Toggle
            label="I confirm these current running facts and comfortable walking"
            selected={Boolean(draft.foundationEvidenceConfirmedAt)}
            onPress={() => {
              void update({
                foundationEvidenceConfirmedAt: draft.foundationEvidenceConfirmedAt
                  ? ''
                  : localCalendarDate(new Date()),
              });
            }}
          />
          {draft.currentTrainingStatus === 'returning_after_break' && (
            <Toggle
              label="I demonstrated these running amounts after my break"
              selected={draft.foundationPostBreakConfirmed === true}
              onPress={() => {
                void update({ foundationPostBreakConfirmed: !draft.foundationPostBreakConfirmed });
              }}
            />
          )}
        </>
      )}
      <AppText style={styles.note}>Historical longest sessions remain separate. This is draft-only research.</AppText>
    </Card>
  );
}

function Availability({ draft, update, focus, part }: OnboardingQuestionBodyProps) {
  const toggle = (day: number) => {
    const present = draft.trainingDays.includes(day);
    const trainingDays = present
      ? draft.trainingDays.filter((value) => value !== day)
      : [...draft.trainingDays, day].sort((a, b) => a - b);
    void update({
      trainingDays,
      minuteLimitConfirmedDays: present
        ? draft.minuteLimitConfirmedDays.filter((value) => value !== day)
        : draft.minuteLimitConfirmedDays,
      preferredLongDay: present && draft.preferredLongDay === day ? null : draft.preferredLongDay,
    });
  };
  const addUnavailableDate = (date: string) => {
    const dates = draft.unavailableDates
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    void update({ unavailableDates: [...new Set([...dates, date])].sort().join(', ') });
  };
  const previewMessage =
    experimental5kPreviewEnabled && draft.goal === '5k' ? experimentalScheduleMessage(draft.trainingDays) : null;
  const minimumDays = minimumOnboardingTrainingDays(draft);
  if (part === 'availability-frequency')
    return (
      <>
        <View>
          <GoalPeek coach="moss" />
          <FrequencyCards
            minimum={minimumDays}
            selected={draft.preferredTrainingFrequency}
            onSelect={(preferredTrainingFrequency) => {
              void update({ preferredTrainingFrequency });
            }}
          />
        </View>
        {minimumDays === 3 && draft.preferredTrainingFrequency === 2 && (
          <AppText style={styles.error}>Select three days to update your preference.</AppText>
        )}
      </>
    );
  if (part === 'availability-days') {
    const requested = draft.foundationFrequency;
    const selectedCount = draft.trainingDays.length;
    const hasRequestedFrequency = requested === 2 || requested === 3;
    const requestedFrequency = hasRequestedFrequency ? requested : 0;
    const frequencyMessage = !hasRequestedFrequency
      ? null
      : selectedCount < requestedFrequency
        ? `You requested ${requestedFrequency} sessions each week. Choose at least ${requestedFrequency} genuinely available weekdays.`
        : `${selectedCount} available day${selectedCount === 1 ? '' : 's'} saved for your requested ${requestedFrequency}-session foundation block. Extra availability is kept; Torto will not remove days automatically.`;
    return (
      <>
        <DayGrid names={weekdayNames} selected={draft.trainingDays} onToggle={toggle} minimum={minimumDays} />
        {frequencyMessage && (
          <Card style={selectedCount < requestedFrequency ? styles.focusCard : styles.experimentalInfo}>
            <AppText variant="meta">SESSION FREQUENCY</AppText>
            <AppText>{frequencyMessage}</AppText>
          </Card>
        )}
        {previewMessage && (
          <Card style={styles.experimentalInfo}>
            <AppText>{previewMessage}</AppText>
          </Card>
        )}
      </>
    );
  }
  if (part === 'availability-preferred')
    return (
      <Card
        style={
          focus === 'available-minutes' || focus === 'available-minutes-confirmation' ? styles.focusCard : undefined
        }
      >
        <Choice
          compact
          label="Preferred day"
          options={[...draft.trainingDays.map(String), 'any']}
          selected={draft.preferredLongDay === null ? 'any' : String(draft.preferredLongDay)}
          display={(value) => (value === 'any' ? 'No preference' : (weekdayNames[Number(value)] ?? value))}
          onSelect={(value) => {
            void update({ preferredLongDay: value === 'any' ? null : Number(value) });
          }}
        />
        <AppText style={styles.note}>We’ll leave room for recovery between sessions.</AppText>
      </Card>
    );
  return (
    <Card>
      <OnboardingDateInput
        accessibilityHint="Opens a calendar to add an unavailable date."
        label="Keep this date free"
        placeholder="Choose a date to add"
        value=""
        onChange={addUnavailableDate}
      />
      <Field
        label="Dates to avoid"
        placeholder="YYYY-MM-DD, YYYY-MM-DD"
        value={draft.unavailableDates}
        onChangeText={(unavailableDates) => {
          void update({ unavailableDates });
        }}
      />
    </Card>
  );
}

function experimentalScheduleMessage(trainingDays: readonly number[]) {
  if (trainingDays.length < 3)
    return `You selected ${trainingDays.length} day${trainingDays.length === 1 ? '' : 's'}. The current experimental 5K programmes require exactly three supported non-consecutive days.`;
  if (trainingDays.length > 3)
    return 'The current experimental 5K programmes require exactly three days. Extra availability remains saved for future programmes.';
  const sorted = [...trainingDays].sort((a, b) => a - b);
  return sorted.every((day, index) => (sorted[(index + 1) % 3] - day + 7) % 7 >= 2)
    ? 'Your three days match the experimental schedule pattern. Other eligibility and draft-policy checks still apply.'
    : 'These days are too close together. Choose three days with at least one recovery day between each session.';
}

function OnboardingAssessmentResult({
  result,
  completionMissing,
  onEditMissing,
  onEditCompletionMissing,
}: {
  result: FitnessAssessmentResult | null;
  completionMissing: string[];
  onEditMissing: () => void;
  onEditCompletionMissing: () => void;
}) {
  const labels: Record<FitnessAssessmentResult['code'], string> = {
    eligible_for_policy_selection: 'Ready to compare with plan options',
    insufficient_information: 'A few details are still needed',
    needs_base_build: 'Build a base first',
    needs_reassessment: 'Recheck your running baseline',
    health_hold: 'Pause and review a concern',
    goal_date_incompatible: 'Adjust the goal date',
    unsupported_goal: 'This goal is not supported yet',
  };
  return (
    <>
      <AppText style={styles.note}>This check does not create a plan or provide medical clearance.</AppText>
      {completionMissing.length > 0 && (
        <Card style={styles.resultCard}>
          <AppText variant="meta">REQUIRED INFORMATION</AppText>
          <AppText variant="label">Complete this before continuing</AppText>
          <AppText>{completionMissing.join(' · ')}</AppText>
          <Button label="Edit required information" tone="secondary" onPress={onEditCompletionMissing} />
        </Card>
      )}
      {result && (
        <Card style={styles.resultCard}>
          <AppText variant="meta">STARTING-POINT CHECK</AppText>
          <AppText variant="title">{labels[result.code]}</AppText>
          <AppText>{result.reasons[0]}</AppText>
          <View style={styles.resultTags}>
            <AppText variant="meta">CAPACITY · {result.classification.replaceAll('_', ' ')}</AppText>
            <AppText variant="meta">EVIDENCE · {result.confidence}</AppText>
          </View>
          {result.missing.length > 0 && (
            <View style={styles.resultSection}>
              <AppText variant="label">Still needed</AppText>
              <AppText>{result.missing.join(' · ')}</AppText>
              <Button label="Edit missing information" tone="secondary" onPress={onEditMissing} />
            </View>
          )}
          {result.alternatives.length > 0 && (
            <View style={styles.resultSection}>
              <AppText variant="label">What you can do</AppText>
              {result.alternatives.map((item) => (
                <AppText key={item}>{item}</AppText>
              ))}
            </View>
          )}
          <AppText style={styles.note}>
            Saved to your account. Open Plan to review your available calendar and next steps.
          </AppText>
        </Card>
      )}
    </>
  );
}
