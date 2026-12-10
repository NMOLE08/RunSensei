import { useCallback, useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Card, Screen } from '@/design/components';
import { AdjustmentPreview } from '@/features/adjustments/AdjustmentPreview';
import { confirmPlanReviewOnDevice, loadPlanReviewOnDevice, type PlanReviewView } from '@/application/planReview';
import { refreshActivePlanReminders } from '@/application/reminderRefresh';

function formatPace(secondsPerKm: number): string {
  const total = Math.round(secondsPerKm);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')} min/km`;
}

export default function PlanReviewScreen() {
  const params = useLocalSearchParams<{ reminderWarning?: string }>();
  const [view, setView] = useState<PlanReviewView | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving' | 'saved' | 'error'>('loading');
  const [message, setMessage] = useState<string | null>(params.reminderWarning ?? null);
  const [reminderWarning, setReminderWarning] = useState<string | null>(params.reminderWarning ?? null);
  const load = useCallback(async () => { try { setStatus('loading'); setMessage(null); setView(await loadPlanReviewOnDevice()); setStatus('ready'); } catch (error) { setMessage(error instanceof Error ? error.message : 'The plan review could not be prepared.'); setStatus('error'); } }, []);
  useEffect(() => { let active = true; loadPlanReviewOnDevice().then((next) => { if (active) { setView(next); setStatus('ready'); } }).catch((error: unknown) => { if (active) { setMessage(error instanceof Error ? error.message : 'The plan review could not be prepared.'); setStatus('error'); } }); return () => { active = false; }; }, []);
  const confirm = async () => { if (!view || view.result.kind === 'unsupported') return; try { setStatus('saving'); setMessage(view.result.kind === 'proposal' ? 'Applying the validated future changes…' : 'Confirming the remaining plan…'); const result = await confirmPlanReviewOnDevice(view.result.inputFingerprint); setReminderWarning(result.reminderWarning); setMessage(result.changed ? 'The revised plan is active.' : 'Your plan was validated. No schedule change was needed.'); setStatus('saved'); } catch (error) { setMessage(error instanceof Error ? error.message : 'The review could not be saved. Refresh and try again.'); setStatus('error'); } };
  const retryReminders = async () => { try { await refreshActivePlanReminders(); setReminderWarning(null); setMessage('The plan is saved and reminders are up to date.'); } catch { setReminderWarning('Reminder update still needs attention. The saved plan and activity were not changed.'); } };
  const proposedStart = view?.paceProposal?.kind === "proposal" ? view.paceProposal.candidate.weeks[0]?.workouts.find((workout) => workout.role === "long")?.target : null;
  const proposal = view?.paceProposal?.kind === 'proposal' ? view.paceProposal : null;
  const adaptation = proposal ? (proposal.adaptation as string) : null;
  const isComfortBaseline = adaptation === 'comfort_baseline';
  const isMeasuredPace = adaptation === 'completed_easy_run_pace';
  const planLengthText = proposal
    ? (proposal.oldWeekCount !== proposal.newWeekCount
      ? `Plan length: ${proposal.oldWeekCount} → ${proposal.newWeekCount} weeks.`
      : 'Your workout dates stay the same.')
    : null;
  const applyLabel = view?.result.kind === 'proposal'
    ? (view?.snapshot.plan.mode === 'real'
      ? (isComfortBaseline ? 'Apply corrected start' : isMeasuredPace ? 'Apply updated pace' : 'Apply revised schedule')
      : 'Apply these changes')
    : (view?.snapshot.plan.mode === 'real' ? 'Continue current plan' : 'Confirm current plan');

  return <Screen><AppText variant="meta">{view?.paceProposal?.kind === "proposal" && view.paceProposal.adaptation === "comfort_baseline" ? "PLAN START REVIEW" : "WORKOUT SAVED / PLAN REVIEW"}</AppText><AppText variant="title">{view?.paceProposal?.kind === "proposal" && view.paceProposal.adaptation === "comfort_baseline" ? "Review opening long run" : "Check what happens next"}</AppText>{view?.snapshot.plan.mode === 'demo' && <AppText variant="meta">DEMO TRAINING CONTENT — NOT REVIEWED COACHING ADVICE</AppText>}{status === 'loading' && <Card><AppText accessibilityLiveRegion="polite">Reassessing the remaining schedule…</AppText></Card>}{view?.snapshot.plan.mode === 'real' ? <Card><AppText>{view.result.explanation}</AppText>{proposal && <>{isComfortBaseline ? <AppText>Proposed first long run: {proposedStart?.kind === "duration_seconds" ? Math.round(proposedStart.value / 60) : "—"} min</AppText> : isMeasuredPace ? <AppText>Updated easy pace: {formatPace(proposal.newEasyPaceSecondsPerKm)}</AppText> : null}{planLengthText && <AppText>{planLengthText} Your completed workouts remain recorded.</AppText>}<AppText>{view.paceReleaseReady ? 'The revised future workouts are ready to apply.' : isComfortBaseline ? "The corrected calendar awaits coach release. Do not follow the old opening long-run target." : "The revised workouts are awaiting coach release. Continuing keeps your current approved workouts."}</AppText></>}</Card> : view && <AdjustmentPreview result={view.result} units={view.units} />}{message && <Card><AppText accessibilityLiveRegion="polite">{message}</AppText></Card>}{status === 'ready' && view?.result.kind !== 'unsupported' && <Button label={applyLabel} onPress={() => { void confirm(); }} />}{status === 'ready' && view?.result.kind === 'proposal' && <Button label="Not now" onPress={() => router.replace('/history')} tone="secondary" accessibilityHint="Leaves the proposal unapplied and the plan awaiting review." />}{status === 'ready' && view?.result.kind === 'unsupported' && <Button label={view.paceProposal?.kind === "proposal" && view.paceProposal.adaptation === "comfort_baseline" ? "Back to Plan" : "Open history"} onPress={() => router.replace(view.paceProposal?.kind === "proposal" && view.paceProposal.adaptation === "comfort_baseline" ? "/(tabs)/plan" : "/history")} tone="secondary" />}{status === 'error' && <Button label="Refresh review" onPress={() => { void load(); }} />}{reminderWarning && <><AppText>{reminderWarning}</AppText><Button label="Retry reminder update" onPress={() => { void retryReminders(); }} tone="secondary" /></>}{status === 'saved' && <Button label="Return to Today" onPress={() => router.replace('/')} />}</Screen>;
}
