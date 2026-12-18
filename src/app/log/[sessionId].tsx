import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Button, Card, Disclosure, Field, Screen } from '@/design/components';
import { recordSessionOutcomeOnDevice, type OutcomeKind } from '@/application/recordSessionOutcome';
import { completedPlannedDistance, meetsPrescriptionTarget } from '@/domain/training/trackedOutcome';
import { displayMinutesToSeconds, displayToMeters, metersToDisplay } from '@/domain/units';
import { decodePrescription } from '@/domain/training/prescription';
import { presentAuthoredWorkout } from '@/features/execution/workoutPresentation';
import { useActivePlan } from '@/features/execution/useActivePlan';
import { StateCard } from '@/features/execution/components';
import { encodeWorkoutFeedback, type WorkoutFeedback } from '@/domain/training/feedback';
import { markWorkoutFeedbackSaved } from '@/application/workoutTracker';
import { localDateOnly } from '@/features/execution/viewModel';
import { colors, radius, spacing } from '@/design/tokens';
import { posthog } from '@/config/posthog';

const options: { kind: OutcomeKind; label: string }[] = [
  { kind: 'as_planned', label: 'As planned' },
  { kind: 'partial', label: 'Partial' },
  { kind: 'different_workout', label: 'Different workout' },
  { kind: 'did_not_run', label: 'Did not run' },
];

function durationCopy(seconds: number) {
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const remainder = whole % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

function nonNegative(value: string | undefined) {
  if (!value || !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function shortDate(value: string | undefined) {
  if (!value) return null;
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function LogSessionScreen() {
  const { sessionId, corrects, trackedId, trackedSeconds, trackedMeters, trackedMode, trackedSource, trackedDate } = useLocalSearchParams<{ sessionId: string; corrects?: string; trackedId?: string; trackedSeconds?: string; trackedMeters?: string; trackedMode?: string; trackedSource?: string; trackedDate?: string }>();
  const { status, data, reload } = useActivePlan();
  const [selection, setSelection] = useState<OutcomeKind | null>(null);
  const [actualDate, setActualDate] = useState(() => trackedId ? trackedDate ?? localDateOnly() : '');
  const [minutes, setMinutes] = useState('');
  const [distance, setDistance] = useState('');
  const [effort, setEffort] = useState('');
  const [comparison, setComparison] = useState<WorkoutFeedback['comparison']>(null);
  const [comfortableDistance, setComfortableDistance] = useState('');
  const [reason, setReason] = useState(trackedMode === 'walk' ? 'Walk' : '');
  const [concern, setConcern] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submissionInFlight = useRef(false);

  if (status === 'loading') return <Screen compact><AppText variant="meta">OPENING CHECK-IN…</AppText></Screen>;
  if (status === 'unavailable') return <Screen compact><StateCard actionLabel="Try again" onAction={reload} title="Logging unavailable">Local storage could not be opened. Nothing has been recorded.</StateCard></Screen>;
  const assignment = data?.snapshot.assignments.find((item) => item.id === sessionId || item.logicalSessionId === sessionId);
  if (!data || !assignment) return <Screen compact><StateCard title="Session unavailable">This session is not in the current active revision.</StateCard></Screen>;

  const prescription = decodePrescription(assignment.prescriptionJson);
  const isTracked = Boolean(trackedId);
  const measured = { durationSeconds: trackedSeconds, distanceMeters: trackedMeters, source: trackedSource };
  const isRealDynamicDistancePlan = data.snapshot.plan.mode === 'real' && data.snapshot.revision.engineVersion.startsWith('dynamic-distance-');
  const isEasyOrLong = assignment.role === 'easy' || assignment.role === 'long';
  const objectivelyMissedTarget = isTracked && !meetsPrescriptionTarget(prescription?.target, measured);
  const isEarlyLongRunReachingDistance = isRealDynamicDistancePlan && assignment.role === 'long' && isTracked && completedPlannedDistance(prescription, measured) && objectivelyMissedTarget;
  const suggestedKind: OutcomeKind = trackedMode === 'walk'
    ? 'different_workout'
    : isTracked
      ? (isEarlyLongRunReachingDistance || !objectivelyMissedTarget)
        ? 'as_planned'
        : 'partial'
      : 'as_planned';
  const kind = selection ?? suggestedKind;
  const isSkipped = kind === 'did_not_run';
  const unitLabel = data.units === 'metric' ? 'km' : 'mi';
  const dateValue = actualDate || assignment.plannedDate;
  const title = prescription ? presentAuthoredWorkout(prescription, assignment.role, data.units).title : assignment.role;
  const savedSeconds = isTracked ? nonNegative(trackedSeconds) : null;
  const savedMeters = isTracked ? nonNegative(trackedMeters) : null;
  const savedDuration = savedSeconds !== null ? durationCopy(savedSeconds) : null;
  const savedDistance = savedMeters !== null ? `${Math.round(metersToDisplay(savedMeters, data.units) * 100) / 100} ${unitLabel}` : null;
  const summaryLabel = corrects ? 'CORRECTION' : isTracked ? 'TRACKED ACTIVITY' : 'CHECK-IN';
  const summaryDate = shortDate(isTracked ? trackedDate ?? localDateOnly() : assignment.plannedDate);
  const visibleOptions = options.filter((option) =>
    (trackedMode !== 'walk' || option.kind === 'different_workout') &&
    (!isTracked || option.kind !== 'did_not_run'),
  );
  const inlineDuration = !isTracked && !isSkipped && kind === 'partial';
  const showComfortableDistance = isRealDynamicDistancePlan
    && isEasyOrLong
    && comparison === 'harder'
    && kind !== 'did_not_run'
    && kind !== 'different_workout'
    && trackedMode !== 'walk'
    && (kind === 'partial' || (isTracked && kind === 'as_planned' && objectivelyMissedTarget))
    && !(isTracked && (!objectivelyMissedTarget || isEarlyLongRunReachingDistance));

  const submit = async () => {
    if (submissionInFlight.current) return;
    setError(null);
    const parsedMinutes = minutes.trim() === '' ? null : Number(minutes);
    const parsedDistance = distance.trim() === '' ? null : Number(distance);
    const parsedComfortable = comfortableDistance.trim() === '' ? null : Number(comfortableDistance);
    if (isTracked && kind === 'did_not_run') return setError('A recorded workout cannot be marked as not done.');
    if (trackedMode === 'walk' && kind !== 'different_workout') return setError('A walk is saved as a different activity.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return setError('Enter a valid date as YYYY-MM-DD.');
    if (!isTracked && ((parsedMinutes !== null && (!Number.isFinite(parsedMinutes) || parsedMinutes < 0)) || (parsedDistance !== null && (!Number.isFinite(parsedDistance) || parsedDistance < 0)))) return setError('Duration and distance must be positive values when supplied.');
    if (inlineDuration && parsedMinutes === null) return setError('Partial activity requires the actual duration.');
    let comfortableDistanceMeters: number | undefined;
    if (showComfortableDistance && parsedComfortable !== null) {
      if (!Number.isFinite(parsedComfortable)) return setError('Comfortable distance must be a positive value when supplied.');
      const roundedComfortableMeters = displayToMeters(parsedComfortable, data.units);
      if (roundedComfortableMeters <= 0) return setError('Comfortable distance must be a positive value when supplied.');
      const totalDistanceMeters = isTracked ? savedMeters : (parsedDistance !== null ? displayToMeters(parsedDistance, data.units) : null);
      if (totalDistanceMeters !== null && roundedComfortableMeters > totalDistanceMeters) return setError('Comfortable distance cannot exceed the total distance.');
      comfortableDistanceMeters = roundedComfortableMeters;
    }
    const exertion = effort.trim() ? Number(effort) : null;
    let reportedEffort: string | null;
    try { reportedEffort = isSkipped ? null : encodeWorkoutFeedback({ version: 1, exertion, comparison, ...(comfortableDistanceMeters !== undefined ? { comfortableDistanceMeters } : {}) }); }
    catch { return setError('Enter a whole number from 1 to 10 for effort, or leave it blank.'); }
    const outcomeKind = kind === 'as_planned' && isTracked && objectivelyMissedTarget && !isEarlyLongRunReachingDistance && comparison === 'harder' ? 'partial' : kind;
    submissionInFlight.current = true;
    setSubmitting(true);
    try {
      const result = await recordSessionOutcomeOnDevice({
        planId: data.snapshot.plan.id,
        revisionId: data.snapshot.revision.id,
        logicalSessionId: assignment.logicalSessionId,
        actualDate: dateValue as `${number}-${number}-${number}`,
        kind: outcomeKind,
        durationSeconds: isSkipped ? null : isTracked ? savedSeconds : parsedMinutes === null ? null : displayMinutesToSeconds(parsedMinutes),
        distanceMeters: isSkipped ? null : isTracked ? savedMeters : parsedDistance === null ? null : displayToMeters(parsedDistance, data.units),
        intendedEffort: prescription?.effortCue ?? null,
        reportedEffort,
        source: trackedSource === 'gps' || trackedSource === 'timer_only' ? trackedSource : 'manual',
        reasons: reason.trim() ? [reason.trim()] : [],
        reviewedConcernFlags: concern ? ['runner_reported_concern'] : [],
        previousLogId: corrects ?? null,
        idempotencyKey: trackedId ?? `${kind}:${dateValue}`,
        trackedRecordingId: trackedId,
      });
      if (result.saved) posthog?.capture('workout_outcome_logged', { outcome_kind: outcomeKind, source: trackedSource === 'gps' || trackedSource === 'timer_only' ? trackedSource : 'manual', is_tracked: isTracked, has_reported_concern: Boolean(concern) });
      if (trackedId) await markWorkoutFeedbackSaved(trackedId).catch(() => undefined);
      if (!result.saved && !trackedId) setError('This response was already saved.');
      else router.replace({ pathname: '/plan-review', params: result.reminderWarning ? { reminderWarning: result.reminderWarning } : {} } as unknown as Href);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The activity could not be saved.');
    } finally {
      submissionInFlight.current = false;
      setSubmitting(false);
    }
  };

  return <Screen compact avoidKeyboardOnAndroid>
    <Card style={styles.summary}>
      <AppText variant="meta" style={styles.summaryLabel}>{summaryLabel}{summaryDate ? ` · ${summaryDate}` : ''}</AppText>
      <AppText variant="section">{title}</AppText>
      {(savedDuration || savedDistance) && <View style={styles.savedRow}>
        {savedDuration && <AppText variant="label" accessibilityLabel={`Recorded duration ${savedDuration}`}>{savedDuration}</AppText>}
        {savedDistance && <AppText variant="label" accessibilityLabel={`Recorded distance ${savedDistance}`}>{savedDistance}</AppText>}
      </View>}
    </Card>

    <View style={styles.section}>
      <AppText variant="label">What happened?</AppText>
      <View style={styles.choices}>
        {visibleOptions.map((option) => (
          <Pressable key={option.kind} accessibilityRole="radio" accessibilityState={{ selected: kind === option.kind }} accessibilityLabel={option.label} onPress={() => setSelection(option.kind)} style={[styles.choice, kind === option.kind && styles.choiceSelected]}>
            <AppText style={[styles.choiceText, kind === option.kind && styles.choiceTextSelected]}>{option.label}</AppText>
          </Pressable>
        ))}
      </View>
    </View>

    {inlineDuration && <Field keyboardType="decimal-pad" label="Duration · minutes" onChangeText={setMinutes} placeholder="Required" value={minutes} />}

    {!isSkipped && <View style={styles.section}>
      <AppText variant="label">How did it feel?</AppText>
      <View style={styles.choices}>
        {([{ value: 'easier', label: 'Easier' }, { value: 'expected', label: 'As expected' }, { value: 'harder', label: 'Harder' }] as const).map((option) => (
          <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ selected: comparison === option.value }} accessibilityLabel={option.label} onPress={() => setComparison(option.value)} style={[styles.choice, comparison === option.value && styles.choiceSelected]}>
            <AppText style={[styles.choiceText, comparison === option.value && styles.choiceTextSelected]}>{option.label}</AppText>
          </Pressable>
        ))}
      </View>
    </View>}

    {showComfortableDistance && <Field keyboardType="decimal-pad" label={`Comfortable distance · ${unitLabel}`} onChangeText={setComfortableDistance} placeholder="Optional" value={comfortableDistance} />}

    <Disclosure title="More details">
      <Field label="Date" onChangeText={setActualDate} placeholder={assignment.plannedDate} value={actualDate} />
      {!isTracked && !isSkipped && !inlineDuration && <Field keyboardType="decimal-pad" label="Duration · minutes" onChangeText={setMinutes} placeholder="Optional" value={minutes} />}
      {!isTracked && !isSkipped && <Field keyboardType="decimal-pad" label={`Distance · ${unitLabel}`} onChangeText={setDistance} placeholder="Optional" value={distance} />}
      <Field label="Reason" onChangeText={setReason} placeholder="Schedule, weather, fatigue…" value={reason} />
      {!isSkipped && <Field keyboardType="number-pad" label="Effort · 1–10" onChangeText={setEffort} placeholder="Optional" value={effort} />}
    </Disclosure>

    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: concern }} accessibilityLabel="Pain or illness concern" accessibilityHint="Pauses your plan for review." onPress={() => setConcern((value) => !value)} style={[styles.concern, concern && styles.concernSelected]}>
      <View style={[styles.checkbox, concern && styles.checkboxSelected]}>{concern && <AppText style={styles.checkMark}>✓</AppText>}</View>
      <View style={styles.concernCopy}>
        <AppText variant="label">Pain or illness concern</AppText>
        <AppText style={styles.concernHint}>Pauses your plan for review.</AppText>
      </View>
    </Pressable>

    {error && <AppText accessibilityLiveRegion="polite" style={styles.error}>{error}</AppText>}

    <Button label={submitting ? 'Saving…' : corrects ? 'Save correction' : 'Save check-in'} onPress={submitting ? undefined : submit} />
    <Button label="Later" onPress={() => router.back()} tone="secondary" />
  </Screen>;
}

const styles = StyleSheet.create({
  summary: { backgroundColor: colors.accentWash, gap: spacing.xs },
  summaryLabel: { color: colors.accentInk },
  savedRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  section: { gap: spacing.sm },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.dividerStrong, borderRadius: radius.large, borderWidth: 1, justifyContent: 'center', minHeight: 52, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  choiceSelected: { backgroundColor: colors.accentWash, borderColor: colors.periwinkle },
  choiceText: { color: colors.ink },
  choiceTextSelected: { color: colors.accentInk },
  concern: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.dividerStrong, borderRadius: radius.large, borderWidth: 1, flexDirection: 'row', gap: spacing.sm, minHeight: 56, padding: spacing.md },
  concernSelected: { backgroundColor: colors.warningWash, borderColor: colors.warning },
  concernCopy: { flex: 1, gap: 2 },
  concernHint: { color: colors.mutedInk, fontSize: 14, lineHeight: 20 },
  checkbox: { alignItems: 'center', borderColor: colors.mutedInk, borderRadius: radius.small, borderWidth: 1.5, height: 22, justifyContent: 'center', width: 22 },
  checkboxSelected: { backgroundColor: colors.warning, borderColor: colors.warning },
  checkMark: { color: colors.onInk, fontSize: 14, fontWeight: '800', lineHeight: 20 },
  error: { color: colors.error },
});
