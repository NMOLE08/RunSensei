import { haptic } from '@/services/haptics';
import { reportAppIssue, trackEvent } from '@/services/telemetry/events';
import { queueNewUserTour } from '@/features/onboarding/NewUserTour';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WelcomeSheet } from '@/features/onboarding/WelcomeSheet';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { AppText, Button, Card } from '@/features/onboarding/JourneyKit';
import { useFitnessAssessmentDraft } from '@/features/onboarding/useFitnessAssessmentDraft';
import type { CoachId, FitnessAssessmentDraft } from '@/domain/assessment/types';
import {
  isReadyForCoachSelection,
  missingOnboardingRequirements,
  requirementsForOnboardingFocus,
  targetForAssessmentMissing,
  targetForOnboardingRequirement,
  validationIssueForRequirement,
  type OnboardingRequirement,
  type OnboardingStep,
} from '@/domain/assessment/onboardingRequirements';
import { useAuth } from '@/features/auth/AuthProvider';
import { experimental5kPreviewEnabled } from '@/config/experimental5kPreview';
import { CoachSelection } from '@/features/coaches/CoachSelection';
import { OnboardingQuestionBody } from '@/features/onboarding/OnboardingQuestionBodies';
import { onboardingQuestionStyles as styles } from '@/features/onboarding/OnboardingQuestionControls';
import { OnboardingQuestionScreenFrame } from '@/features/onboarding/OnboardingQuestionScreen';
import { validateTrainingProfileStep } from '@/features/onboarding/trainingProfileValidation';
import { onboardingPlanDateIssue } from '@/features/onboarding/onboardingPlanDates';
import {
  normalizeOnboardingReturnTo,
  onboardingContinueLabel,
  trainingProfileEntryPath,
  trainingProfileExitTarget,
} from '@/features/onboarding/onboardingNavigation';
import { onboardingProgressPercent, parseOnboardingProgress } from '@/features/onboarding/journeyProgress';
import { finishOnboarding } from '@/features/paywall/onboardingPaywall';
import {
  indexOfOnboardingQuestionScreen,
  onboardingQuestionScreens,
  partForOnboardingFocus,
  resolveOnboardingQuestionScreen,
  type OnboardingFlowMode,
} from '@/features/onboarding/questionFlow';

type Step = OnboardingStep;
const steps = ['running', 'performance', 'goal', 'availability', 'assessment', 'coach'] as const;
const route = (
  step: Step,
  part?: string,
  returnTo?: string,
  focus?: string,
  mode?: OnboardingFlowMode,
  fromProgress?: number,
) =>
  ({
    pathname: '/onboarding/[step]',
    params: {
      step,
      ...(part ? { part } : {}),
      ...(returnTo ? { returnTo } : {}),
      ...(focus ? { focus } : {}),
      ...(mode === 'training_profile' ? { mode } : {}),
      ...(fromProgress !== undefined ? { fromProgress: String(fromProgress) } : {}),
    },
  }) as unknown as Href;

export default function OnboardingScreen() {
  const params = useLocalSearchParams<{
    step?: string;
    part?: string;
    returnTo?: string;
    focus?: string;
    mode?: string;
    fromProgress?: string;
  }>();
  const value = params.step;
  const flowMode: OnboardingFlowMode = params.mode === 'training_profile' ? 'training_profile' : 'initial';
  const returnTo = normalizeOnboardingReturnTo(params.returnTo);
  const focus = params.focus;
  const step = steps.includes(value as Step) ? (value as Step) : 'running';
  const reviewingAnswer = flowMode === 'initial' && returnTo === '/onboarding/assessment' && !focus;
  const { draft, error, update, assess, syncRemote, saveAndSync, completeWithCoach, retry } =
    useFitnessAssessmentDraft(flowMode === 'initial' && !reviewingAnswer);
  const [result, setResult] = useState<Awaited<ReturnType<typeof assess>>>(null);
  const [busy, setBusy] = useState(false);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const [stepErrors, setStepErrors] = useState<OnboardingRequirement[]>([]);
  const submitting = useRef(false);
  const navigationPending = useRef(false);
  const auth = useAuth();
  const [welcome, setWelcome] = useState<CoachId | null>(null);
  const [completedFirstOnboarding, setCompletedFirstOnboarding] = useState(false);
  useEffect(() => {
    if (!draft || welcome) return;
    const screens = onboardingQuestionScreens(draft, flowMode, experimental5kPreviewEnabled, focus);
    const requested = params.part ?? partForOnboardingFocus(focus) ?? undefined;
    const resolved = resolveOnboardingQuestionScreen(screens, step, requested);
    if (params.part && resolved.id !== params.part)
      router.replace(route(resolved.routeStep, resolved.id, returnTo ?? undefined, focus, flowMode));
    // Profile and review edits are saved explicitly. Back should leave the saved answer intact.
    if (flowMode === 'training_profile' || reviewingAnswer) return;
    const timer = setTimeout(() => {
      if (!submitting.current) void syncRemote(resolved.routeStep);
    }, 600);
    return () => clearTimeout(timer);
  }, [draft, flowMode, focus, params.part, returnTo, step, syncRemote, welcome, reviewingAnswer]);
  if (!draft)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FCFAF6' }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 16 }}>
          {error ? (
            <Card>
              <AppText variant="section">Let’s try again</AppText>
              <AppText style={styles.error}>{error}</AppText>
              <Button label="Try again" onPress={retry} />
            </Card>
          ) : (
            <ActivityIndicator accessibilityLabel="Opening your details" color="#C44209" />
          )}
        </ScrollView>
      </SafeAreaView>
    );
  const finish = async (path: string) => {
    if (submitting.current) return;
    submitting.current = true;
    try {
      await finishOnboarding({
        ownerId: auth.user?.id ?? null,
        onboardingStatus: auth.onboarding?.status ?? null,
        justCompleted: completedFirstOnboarding,
        flowMode,
        returnTo,
        destination: path,
        retry: () => auth.retry(),
        navigate: (destination) => router.replace(destination as Href),
      });
    } finally {
      submitting.current = false;
    }
  };
  if (welcome)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FCFAF6' }}>
        <WelcomeSheet
          name={welcome === 'moss' ? 'Moss' : 'Jett'}
          coach={<CoachRiveAnimation coach={welcome} kind="opening" playOnce />}
          onHome={() => {
            void finish('/');
          }}
          onProfile={() => {
            void finish(trainingProfileEntryPath('/profile'));
          }}
        />
      </SafeAreaView>
    );
  const screens = onboardingQuestionScreens(draft, flowMode, experimental5kPreviewEnabled, focus);
  const requestedPart = params.part ?? partForOnboardingFocus(focus) ?? undefined;
  const currentScreen = resolveOnboardingQuestionScreen(screens, step, requestedPart);
  const position = indexOfOnboardingQuestionScreen(screens, currentScreen.id) + 1;
  const initialProgressPercent = parseOnboardingProgress(params.fromProgress);
  const previous = screens[position - 2];
  const next = screens[position];
  const navigate = (target: typeof currentScreen, replace = false) => {
    if (navigationPending.current) return;
    navigationPending.current = true;
    const href = route(
      target.routeStep,
      target.id,
      returnTo ?? undefined,
      undefined,
      flowMode,
      onboardingProgressPercent(position, screens.length),
    );
    (replace ? router.replace : router.push)(href);
    setTimeout(() => {
      navigationPending.current = false;
    }, 250);
  };
  const focusedProfileEdit = flowMode === 'training_profile' && returnTo !== null && returnTo !== '/profile';
  const profileValidation =
    flowMode === 'training_profile'
      ? validateTrainingProfileStep(draft, currentScreen.id, { focused: focusedProfileEdit, focus })
      : undefined;
  const waitingForRoutine =
    !focusedProfileEdit &&
    currentScreen.id === 'running-profile-context' &&
    (draft.observedWeeklyRunFrequency === 'unknown' || draft.runningConsistency === 'unknown');
  const completionMissing = missingOnboardingRequirements(draft);
  const currentMissing = completionMissing.filter((item) => currentScreen.requirements.includes(item));
  const checkSchedule =
    currentScreen.id === 'availability-days' || currentScreen.id === 'assessment' || currentScreen.id === 'coach';
  const dateIssue =
    currentScreen.id === 'goal-dates' || checkSchedule ? onboardingPlanDateIssue(draft, checkSchedule) : null;
  const requiresAnswersToContinue =
    currentScreen.id === 'goal-dates' ||
    currentScreen.id === 'availability-frequency' ||
    currentScreen.id === 'availability-days';
  const missingForCurrent = () => {
    setStepErrors(currentMissing);
    return currentMissing;
  };
  const updateFirst5Selection = (change: Partial<FitnessAssessmentDraft>) => {
    const initiallyUnanswered = currentScreen.id === 'first5-check' && missingForCurrent().length > 0;
    const candidate = { ...draft, ...change };
    const complete = currentScreen.requirements.every(
      (requirement) => !missingOnboardingRequirements(candidate).includes(requirement),
    );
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
    submitting.current = true;
    setBusy(true);
    setCompletionError(null);
    try {
      const nextResult = await assess();
      setResult(nextResult);
      if (!nextResult || !isReadyForCoachSelection(draft)) return;
      // The remote answer save is part of this boundary, not a background retry.
      const synced = await syncRemote(returnTo ? 'assessment' : 'coach');
      if (!synced) return;
      if (returnTo) {
        router.replace(returnTo as Href);
        return;
      }
      const coach = screens.find((item) => item.id === 'coach');
      if (coach) navigate(coach, true);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const confirmCoach = async (coachId: CoachId) => {
    if (submitting.current || dateIssue) return;
    const blockingRequirement = completionMissing.find(
      (requirement) => requirement !== 'coach_selection' && requirement !== 'coach_introduction',
    );
    if (blockingRequirement) {
      const target = targetForOnboardingRequirement(blockingRequirement);
      router.replace(route(target.step, partForOnboardingFocus(target.focus) ?? undefined, undefined, target.focus));
      return;
    }
    submitting.current = true;
    setBusy(true);
    setCompletionError(null);
    try {
      const completed = await completeWithCoach(coachId);
      if (!completed) return;
      const firstCompletion =
        auth.onboarding?.status === 'not_started' || auth.onboarding?.status === 'in_progress';
      if (auth.user && auth.onboarding?.status !== 'completed') {
        trackEvent('onboarding_completed', {});
        await queueNewUserTour(auth.user.id).catch(() => undefined);
      }
      // Refreshing auth remounts the stack. Let the runner choose their destination first.
      haptic('success');
      setCompletedFirstOnboarding(firstCompletion);
      setWelcome(coachId);
    } catch (error) {
      reportAppIssue('onboarding_completion', error);
      setCompletionError(
        'Your coach choice is saved locally, but onboarding could not be completed. Check your connection and try again.',
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const continueToNext = async () => {
    if (submitting.current || busy || dateIssue || missingForCurrent().length || !next) return;
    submitting.current = true;
    setBusy(true);
    setCompletionError(null);
    try {
      const synced = await syncRemote(currentScreen.routeStep);
      if (!synced) return;
      trackEvent('onboarding_step_completed', { step: position });
      navigate(next);
    } finally {
      submitting.current = false;
      setBusy(false);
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
      if (!(await saveAndSync(currentScreen.routeStep))) return;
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
  const saveChanges = async () => {
    if (submitting.current || dateIssue || missingForCurrent().length || !returnTo) return;
    submitting.current = true;
    setBusy(true);
    try {
      if ((await saveAndSync(currentScreen.routeStep)) && (reviewingAnswer || (await assess())))
        router.replace(returnTo as Href);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const editAssessmentMissing = () => {
    const target = targetForAssessmentMissing(result?.missing ?? []);
    if (target) {
      const part = partForOnboardingFocus(target.focus);
      router.replace(
        route(
          target.step,
          part ?? undefined,
          '/onboarding/assessment',
          target.focus,
          part === 'running-history' || part === 'running-capacity' ? 'training_profile' : undefined,
        ),
      );
    }
  };
  const focusedMissing = requirementsForOnboardingFocus(focus).find((requirement) =>
    completionMissing.includes(requirement),
  );
  const activeRequirement =
    focusedMissing ?? stepErrors.find((requirement) => completionMissing.includes(requirement)) ?? null;
  const activeIssue = activeRequirement ? validationIssueForRequirement(activeRequirement) : null;
  const fieldError = (requirement: OnboardingRequirement) =>
    activeRequirement === requirement ? validationIssueForRequirement(requirement).message : null;
  const editCompletionMissing = () => {
    const requirement = completionMissing[0];
    if (!requirement) return;
    const target = targetForOnboardingRequirement(requirement);
    const part = partForOnboardingFocus(target.focus);
    router.replace(
      route(
        target.step,
        part ?? undefined,
        '/onboarding/assessment',
        target.focus,
        part === 'running-history' || part === 'running-capacity' ? 'training_profile' : undefined,
      ),
    );
  };
  const body =
    currentScreen.id === 'coach' ? (
      <CoachSelection
        busy={busy || Boolean(dateIssue)}
        initialCoach={draft.coachId}
        initialIntroductionAcknowledged={draft.coachIntroAcknowledged}
        onConfirm={confirmCoach}
        onSelectionChange={(coachId) => {
          void update({ coachId, coachIntroAcknowledged: false });
        }}
        onIntroductionSatisfied={(coachId) => {
          void update({ coachId, coachIntroAcknowledged: true });
        }}
        persistenceError={error ?? completionError}
      />
    ) : (
      <OnboardingQuestionBody
        draft={draft}
        update={update}
        focus={focus}
        part={currentScreen.id}
        onCompleteFirst5={updateFirst5Selection}
        fieldError={fieldError}
        result={result}
        onReviewEdit={
          returnTo || busy
            ? undefined
            : (id) => {
                const target = screens.find((item) => item.id === id);
                if (target) router.replace(route(target.routeStep, target.id, '/onboarding/assessment'));
              }
        }
        completionMissing={completionMissing
          .filter((item) => item !== 'coach_selection' && item !== 'coach_introduction')
          .map((item) => targetForOnboardingRequirement(item).label)}
        onEditMissing={editAssessmentMissing}
        onEditCompletionMissing={editCompletionMissing}
      />
    );
  const isAssessment = currentScreen.id === 'assessment';
  const onContinue =
    flowMode === 'training_profile'
      ? continueTrainingProfile
      : currentScreen.id === 'coach'
        ? undefined
        : isAssessment
          ? saveAssessment
          : returnTo
            ? saveChanges
            : continueToNext;
  const exitAfterEdit = returnTo && (returnTo !== '/profile' || flowMode !== 'training_profile');
  const onBack = exitAfterEdit
    ? () => router.replace(returnTo as Href)
    : previous
      ? () => navigate(previous, true)
      : flowMode === 'training_profile'
        ? () => router.replace(trainingProfileExitTarget(returnTo) as Href)
        : undefined;
  const standardLabel = onboardingContinueLabel(flowMode, Boolean(next), returnTo);
  const nextLabel = isAssessment
    ? 'Check my starting point'
    : next && !focusedProfileEdit
      ? (profileValidation?.emptyAction ?? standardLabel)
      : standardLabel;
  return (
    <OnboardingQuestionScreenFrame
      draft={draft}
      context={flowMode}
      screen={currentScreen}
      position={position}
      total={screens.length}
      initialProgressPercent={initialProgressPercent}
      onBack={onBack}
      onContinue={onContinue}
      busy={busy}
      continueLabel={busy ? (isAssessment ? 'Checking…' : 'Saving…') : nextLabel}
      continueDisabled={
        busy ||
        Boolean(profileValidation?.error) ||
        Boolean(dateIssue) ||
        (requiresAnswersToContinue && currentMissing.length > 0)
      }
      error={
        currentScreen.id === 'coach'
          ? null
          : (error ??
            completionError ??
            (waitingForRoutine ? undefined : profileValidation?.error) ??
            activeIssue?.message)
      }
    >
      {body}
      {dateIssue && (
        <Card style={styles.focusCard}>
          <AppText>{dateIssue.message}</AppText>
          {currentScreen.id !== 'goal-dates' && (
            <Button
              label="Edit dates"
              tone="secondary"
              onPress={() => router.push(route('goal', 'goal-dates', returnTo ?? undefined))}
            />
          )}
        </Card>
      )}
    </OnboardingQuestionScreenFrame>
  );
}
