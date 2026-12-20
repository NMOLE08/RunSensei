import { reportAppIssue, trackEvent } from '@/services/telemetry/events';
import { queueNewUserTour } from '@/features/onboarding/NewUserTour';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { AppText, Button, Card, Screen } from '@/design/components';
import { useFitnessAssessmentDraft } from '@/features/onboarding/useFitnessAssessmentDraft';
import type { CoachId, FitnessAssessmentDraft } from '@/domain/assessment/types';
import { isReadyForCoachSelection, missingOnboardingRequirements, requirementsForOnboardingFocus, targetForAssessmentMissing, targetForOnboardingRequirement, validationIssueForRequirement, type OnboardingRequirement, type OnboardingStep } from '@/domain/assessment/onboardingRequirements';
import { useAuth } from '@/features/auth/AuthProvider';
import { experimental5kPreviewEnabled } from '@/config/experimental5kPreview';
import { CoachSelection } from '@/features/coaches/CoachSelection';
import { OnboardingQuestionBody } from '@/features/onboarding/OnboardingQuestionBodies';
import { onboardingQuestionStyles as styles } from '@/features/onboarding/OnboardingQuestionControls';
import { OnboardingQuestionScreenFrame } from '@/features/onboarding/OnboardingQuestionScreen';
import { validateTrainingProfileStep } from '@/features/onboarding/trainingProfileValidation';
import { onboardingPlanDateIssue } from '@/features/onboarding/onboardingPlanDates';
import { normalizeOnboardingReturnTo, onboardingContinueLabel, trainingProfileEntryPath, trainingProfileExitTarget } from '@/features/onboarding/onboardingNavigation';
import { indexOfOnboardingQuestionScreen, onboardingQuestionScreens, partForOnboardingFocus, resolveOnboardingQuestionScreen, type OnboardingFlowMode } from '@/features/onboarding/questionFlow';

type Step = OnboardingStep;
const steps = ['running', 'performance', 'goal', 'availability', 'assessment', 'coach'] as const;
const route = (step: Step, part?: string, returnTo?: string, focus?: string, mode?: OnboardingFlowMode) => ({ pathname: '/onboarding/[step]', params: { step, ...(part ? { part } : {}), ...(returnTo ? { returnTo } : {}), ...(focus ? { focus } : {}), ...(mode === 'training_profile' ? { mode } : {}) } } as unknown as Href);

export default function OnboardingScreen() {
  const params = useLocalSearchParams<{ step?: string; part?: string; returnTo?: string; focus?: string; mode?: string }>(); const value = params.step; const flowMode: OnboardingFlowMode = params.mode === 'training_profile' ? 'training_profile' : 'initial'; const returnTo = normalizeOnboardingReturnTo(params.returnTo); const focus = params.focus; const step = steps.includes(value as Step) ? value as Step : 'running';
  const { draft, error, update, assess, syncRemote, saveAndSync, completeWithCoach, retry } = useFitnessAssessmentDraft(flowMode === 'initial'); const [result, setResult] = useState<Awaited<ReturnType<typeof assess>>>(null); const [busy, setBusy] = useState(false); const [completionError, setCompletionError] = useState<string | null>(null); const [stepErrors, setStepErrors] = useState<OnboardingRequirement[]>([]); const submitting = useRef(false); const navigationPending = useRef(false); const auth = useAuth();
  useEffect(() => {
    if (!draft) return;
    const screens = onboardingQuestionScreens(draft, flowMode, experimental5kPreviewEnabled, focus);
    const requested = params.part ?? partForOnboardingFocus(focus) ?? undefined;
    const resolved = resolveOnboardingQuestionScreen(screens, step, requested);
    if (params.part && resolved.id !== params.part) router.replace(route(resolved.routeStep, resolved.id, returnTo ?? undefined, focus, flowMode));
    // Training Profile edits are saved explicitly. They belong to an already
    // completed account, so browsing optional sections must not write progress.
    if (flowMode === 'training_profile') return;
    const timer = setTimeout(() => { void syncRemote(resolved.routeStep); }, 600);
    return () => clearTimeout(timer);
  }, [draft, flowMode, focus, params.part, returnTo, step, syncRemote]);
  if (!draft) return <Screen><AppText variant="meta">OPENING FITNESS ASSESSMENT…</AppText>{error && <><AppText style={styles.error}>{error}</AppText><Button label="Try again" onPress={retry} /></>}</Screen>;
  const screens = onboardingQuestionScreens(draft, flowMode, experimental5kPreviewEnabled, focus);
  const requestedPart = params.part ?? partForOnboardingFocus(focus) ?? undefined;
  const currentScreen = resolveOnboardingQuestionScreen(screens, step, requestedPart);
  const position = indexOfOnboardingQuestionScreen(screens, currentScreen.id) + 1;
  const previous = screens[position - 2]; const next = screens[position];
  const navigate = (target: typeof currentScreen, replace = false) => { if (navigationPending.current) return; navigationPending.current = true; const href = route(target.routeStep, target.id, returnTo ?? undefined, undefined, flowMode); (replace ? router.replace : router.push)(href); setTimeout(() => { navigationPending.current = false; }, 250); };
  const focusedProfileEdit = flowMode === 'training_profile' && returnTo !== null && returnTo !== '/profile';
  const profileValidation = flowMode === 'training_profile'
    ? validateTrainingProfileStep(draft, currentScreen.id, { focused: focusedProfileEdit, focus })
    : undefined;
  const completionMissing = missingOnboardingRequirements(draft);
  const currentMissing = completionMissing.filter((item) => currentScreen.requirements.includes(item));
  const checkSchedule = currentScreen.id === 'availability-days' || currentScreen.id === 'assessment' || currentScreen.id === 'coach';
  const dateIssue = currentScreen.id === 'goal-dates' || checkSchedule ? onboardingPlanDateIssue(draft, checkSchedule) : null;
  const requiresAnswersToContinue = currentScreen.id === 'goal-dates' || currentScreen.id === 'availability-frequency' || currentScreen.id === 'availability-days';
  const missingForCurrent = () => { setStepErrors(currentMissing); return currentMissing; };
  const updateFirst5Selection = (change: Partial<FitnessAssessmentDraft>) => {
    const initiallyUnanswered = currentScreen.id === 'first5-check' && missingForCurrent().length > 0;
    const candidate = { ...draft, ...change };
    const complete = currentScreen.requirements.every((requirement) => !missingOnboardingRequirements(candidate).includes(requirement));
    void update(change).then(() => {
      if (!initiallyUnanswered || !complete || returnTo || navigationPending.current) return;
      // Rebuild after the answer because selecting "established" adds conditional screens.
      const candidateScreens = onboardingQuestionScreens(candidate, flowMode, experimental5kPreviewEnabled);
      const candidateIndex = indexOfOnboardingQuestionScreen(candidateScreens, currentScreen.id);
      const nextScreen = candidateScreens[candidateIndex + 1];
      if (candidateIndex >= 0 && nextScreen) navigate(nextScreen);
    });
  };
  const saveAssessment = async () => {
    if (submitting.current || dateIssue) return;
    submitting.current = true; setBusy(true); setCompletionError(null);
    try {
      const nextResult = await assess();
      setResult(nextResult);
      if (!nextResult || !isReadyForCoachSelection(draft)) return;
      // The remote answer save is part of this boundary, not a background retry.
      const synced = await syncRemote(returnTo ? 'assessment' : 'coach');
      if (!synced) return;
      if (returnTo) { router.replace(returnTo as Href); return; }
      const coach = screens.find((item) => item.id === 'coach');
      if (coach) navigate(coach, true);
    } finally {
      submitting.current = false; setBusy(false);
    }
  };
  const confirmCoach = async (coachId: CoachId) => {
    if (submitting.current || dateIssue) return;
    const blockingRequirement = completionMissing.find(requirement => requirement !== 'coach_selection' && requirement !== 'coach_introduction');
    if (blockingRequirement) {
      const target = targetForOnboardingRequirement(blockingRequirement);
      router.replace(route(target.step, partForOnboardingFocus(target.focus) ?? undefined, undefined, target.focus));
      return;
    }
    submitting.current = true; setBusy(true); setCompletionError(null);
    try {
      const completed = await completeWithCoach(coachId);
      if (!completed) return;
      if (auth.user && auth.onboarding?.status !== 'completed') {
        trackEvent('onboarding_completed', {});
        await queueNewUserTour(auth.user.id).catch(() => undefined);
      }
      await auth.retry();
      Alert.alert(
        'Make your guidance more personal',
        'Onboarding is complete. Optional Training Profile details can improve future guidance, and they never block your saved plan.',
        [
          { text: 'Later', style: 'cancel', onPress: () => router.replace('/' as Href) },
          { text: 'Open training profile', onPress: () => router.replace(trainingProfileEntryPath('/profile') as Href) },
        ],
      );
    } catch (error) { reportAppIssue('onboarding_completion', error); setCompletionError('Your coach choice is saved locally, but onboarding could not be completed. Check your connection and try again.'); } finally { submitting.current = false; setBusy(false); }
  };
  const continueToNext = async () => {
    if (submitting.current || busy || dateIssue || missingForCurrent().length || !next) return;
    submitting.current = true; setBusy(true); setCompletionError(null);
    try {
      const synced = await syncRemote(currentScreen.routeStep);
      if (!synced) return;
      trackEvent('onboarding_step_completed', { step: position });
      navigate(next);
    } finally {
      submitting.current = false; setBusy(false);
    }
  };
  // Focused Plan-blocker edits save once and return; Profile entry walks the optional sections.
  const continueTrainingProfile = async () => {
    if (submitting.current || profileValidation?.error || missingForCurrent().length) return;
    submitting.current = true;
    setBusy(true);
    try {
      if (currentScreen.id === 'performance-details' && profileValidation?.emptyAction) {
        await update({ performanceKind: 'unknown', performanceEffort: 'unknown', performanceQuality: 'unknown' });
      }
      if (!await saveAndSync(currentScreen.routeStep)) return;
      if (focusedProfileEdit || !next) {
        if (await assess()) router.replace(trainingProfileExitTarget(returnTo) as Href);
        return;
      }
      navigate(next);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const saveChanges = () => { if (dateIssue || missingForCurrent().length) return; void saveAndSync(currentScreen.routeStep).then(async (saved) => { if (!saved || !returnTo) return; const nextResult = await assess(); if (nextResult) router.replace(returnTo as Href); }); };
  const editAssessmentMissing = () => { const target = targetForAssessmentMissing(result?.missing ?? []); if (target) { const part = partForOnboardingFocus(target.focus); router.replace(route(target.step, part ?? undefined, '/onboarding/assessment', target.focus, part === 'running-history' || part === 'running-capacity' ? 'training_profile' : undefined)); } };
  const focusedMissing = requirementsForOnboardingFocus(focus).find((requirement) => completionMissing.includes(requirement));
  const activeRequirement = focusedMissing ?? stepErrors.find((requirement) => completionMissing.includes(requirement)) ?? null;
  const activeIssue = activeRequirement ? validationIssueForRequirement(activeRequirement) : null;
  const fieldError = (requirement: OnboardingRequirement) => activeRequirement === requirement ? validationIssueForRequirement(requirement).message : null;
  const editCompletionMissing = () => { const requirement = completionMissing[0]; if (!requirement) return; const target = targetForOnboardingRequirement(requirement); const part = partForOnboardingFocus(target.focus); router.replace(route(target.step, part ?? undefined, '/onboarding/assessment', target.focus, part === 'running-history' || part === 'running-capacity' ? 'training_profile' : undefined)); };
  const body = currentScreen.id === 'coach' ? <CoachSelection busy={busy || Boolean(dateIssue)} initialCoach={draft.coachId} initialIntroductionAcknowledged={draft.coachIntroAcknowledged} onConfirm={confirmCoach} onSelectionChange={(coachId) => { void update({ coachId, coachIntroAcknowledged: false }); }} onIntroductionSatisfied={(coachId) => { void update({ coachId, coachIntroAcknowledged: true }); }} persistenceError={error ?? completionError} /> : <OnboardingQuestionBody draft={draft} update={update} focus={focus} part={currentScreen.id} onCompleteFirst5={updateFirst5Selection} fieldError={fieldError} result={result} busy={busy} assessmentBlocked={Boolean(dateIssue)} completionMissing={completionMissing.filter((item) => item !== 'coach_selection' && item !== 'coach_introduction').map((item) => targetForOnboardingRequirement(item).label)} onAssess={() => { void saveAssessment(); }} onEditMissing={editAssessmentMissing} onEditCompletionMissing={editCompletionMissing} />;
  const onContinue = flowMode === 'training_profile' ? () => { void continueTrainingProfile(); } : currentScreen.id === 'coach' || currentScreen.id === 'assessment' ? undefined : returnTo ? saveChanges : () => { void continueToNext(); };
  return <Screen avoidKeyboardOnAndroid><OnboardingQuestionScreenFrame context={flowMode} screen={currentScreen} position={position} total={screens.length} onBack={previous && !focusedProfileEdit ? () => navigate(previous, true) : flowMode === 'training_profile' ? () => router.replace(trainingProfileExitTarget(returnTo) as Href) : undefined} onContinue={onContinue} continueLabel={profileValidation?.emptyAction ?? onboardingContinueLabel(flowMode, Boolean(next), returnTo)} continueDisabled={busy || Boolean(profileValidation?.error) || Boolean(dateIssue) || (requiresAnswersToContinue && currentMissing.length > 0)} error={stepErrors.length ? `Required before continuing: ${stepErrors.map((requirement) => validationIssueForRequirement(requirement).message).join(' · ')}` : error ?? completionError ?? profileValidation?.error}>{activeIssue && currentScreen.id !== 'assessment' && <Card style={styles.focusCard}><AppText variant="label">REQUIRED ANSWER NEEDS ATTENTION</AppText><AppText>{activeIssue.message}</AppText></Card>}{body}{dateIssue && <Card style={styles.focusCard}><AppText>{dateIssue.message}</AppText>{currentScreen.id !== 'goal-dates' && <Button label="Edit dates" tone="secondary" onPress={() => router.push(route('goal', 'goal-dates', returnTo ?? undefined))} />}</Card>}</OnboardingQuestionScreenFrame></Screen>;
}
