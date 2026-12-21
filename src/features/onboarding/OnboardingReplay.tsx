import { haptic } from '@/services/haptics';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { BackHandler } from 'react-native';

import { experimental5kPreviewEnabled as experimental } from '@/config/experimental5kPreview';
import {
  missingOnboardingRequirements,
  targetForOnboardingRequirement,
  validationIssueForRequirement,
} from '@/domain/assessment/onboardingRequirements';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import { CoachSelection } from '@/features/coaches/CoachSelection';
import { ReplayTour } from './NewUserTour';
import { createReplay, replayReducer, replayScreens } from './replayState';
import { onboardingPlanDateIssue } from './onboardingPlanDates';
import { OnboardingQuestionBody } from './OnboardingQuestionBodies';
import { OnboardingQuestionScreenFrame } from './OnboardingQuestionScreen';
import { validateTrainingProfileStep } from './trainingProfileValidation';
import { WelcomeSheet } from './WelcomeSheet';

export function OnboardingReplay({ onExit }: { onExit: () => void }) {
  const [state, dispatch] = useReducer(replayReducer, undefined, () =>
    createReplay(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'),
  );
  const [attemptedContinue, setAttemptedContinue] = useState(false);

  const screens = replayScreens(state, experimental);
  const foundIndex = screens.findIndex(({ id }) => id === state.part);
  const index = foundIndex >= 0 ? foundIndex : 0;
  const screen = screens[index]!;

  const isFirstMain = state.mode === 'initial' && index === 0 && state.beforeEdit === null;

  const handleBack = useCallback(() => {
    setAttemptedContinue(false);
    if (isFirstMain) {
      onExit();
    } else {
      dispatch({ type: 'back', experimental });
    }
  }, [isFirstMain, onExit]);

  useEffect(() => {
    if (state.phase !== 'questions') return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });

    return () => subscription.remove();
  }, [handleBack, state.phase]);

  if (state.phase === 'welcome' && state.draft.coachId) {
    const coachName = state.draft.coachId === 'moss' ? 'Moss' : 'Jett';

    return (
      <WelcomeSheet
        name={coachName}
        coach={<CoachRiveAnimation coach={state.draft.coachId} kind="opening" playOnce />}
        onExitPreview={onExit}
        onHome={() => dispatch({ type: 'tour' })}
        onProfile={() => dispatch({ type: 'profile' })}
      />
    );
  }

  if (state.phase === 'tour') {
    return <ReplayTour onExit={onExit} />;
  }

  const missing = missingOnboardingRequirements(state.draft).filter(
    (requirement) => requirement !== 'coach_selection' && requirement !== 'coach_introduction',
  );
  const currentMissing =
    screen.id === 'assessment' ? missing : missing.filter((requirement) => screen.requirements.includes(requirement));
  const firstMissing = currentMissing[0];

  const planDateIssue =
    screen.id === 'goal-dates' ||
    screen.id === 'availability-days' ||
    screen.id === 'assessment' ||
    screen.id === 'coach'
      ? onboardingPlanDateIssue(state.draft, screen.id !== 'goal-dates')
      : undefined;

  const profileValidation =
    state.mode === 'training_profile'
      ? validateTrainingProfileStep(state.draft, screen.id, { focused: false })
      : undefined;

  const missingError = attemptedContinue && firstMissing ? validationIssueForRequirement(firstMissing).message : null;

  const waitingForRoutine =
    screen.id === 'running-profile-context' &&
    (state.draft.observedWeeklyRunFrequency === 'unknown' || state.draft.runningConsistency === 'unknown');
  const error = planDateIssue?.message ?? (waitingForRoutine ? undefined : profileValidation?.error) ?? missingError;

  const continueDisabled = Boolean(
    planDateIssue ||
      profileValidation?.error ||
      ((screen.id === 'goal-dates' || screen.id === 'availability-frequency' || screen.id === 'availability-days') &&
        currentMissing.length > 0),
  );

  const lastOptional = state.mode === 'training_profile' && index === screens.length - 1;

  const continueLabel = state.beforeEdit
    ? 'Apply to preview'
    : screen.id === 'assessment'
      ? 'Check my starting point'
      : lastOptional
        ? 'Finish preview'
        : (profileValidation?.emptyAction ?? 'Continue');

  const completionMissing = missing.map((requirement) => targetForOnboardingRequirement(requirement).label);

  const edit = (part: typeof state.part) => {
    setAttemptedContinue(false);
    dispatch({ type: 'edit', part });
  };

  const editFirstMissing = () => {
    if (!firstMissing) {
      return;
    }

    const target = screens.find((candidate) => candidate.requirements.includes(firstMissing));
    if (target) {
      edit(target.id);
    }
  };

  const handleContinue = () => {
    if (firstMissing) {
      setAttemptedContinue(true);
      return;
    }

    if (planDateIssue || profileValidation?.error) {
      return;
    }

    if (screen.id === 'performance-details' && profileValidation?.emptyAction) {
      dispatch({
        type: 'update',
        change: { performanceKind: 'unknown', performanceEffort: 'unknown', performanceQuality: 'unknown' },
      });
    }
    setAttemptedContinue(false);
    dispatch({ type: 'next', experimental });
  };

  return (
    <OnboardingQuestionScreenFrame
      draft={state.draft}
      context={state.mode}
      screen={screen}
      position={index + 1}
      total={screens.length}
      onBack={isFirstMain ? undefined : handleBack}
      onExitPreview={onExit}
      onContinue={screen.id === 'coach' ? undefined : handleContinue}
      continueDisabled={continueDisabled}
      continueLabel={continueLabel}
      error={error}
    >
      {screen.id === 'coach' ? (
        <CoachSelection
          initialCoach={state.draft.coachId}
          initialIntroductionAcknowledged={state.draft.coachIntroAcknowledged}
          busy={Boolean(planDateIssue || firstMissing)}
          persistenceError={null}
          onSelectionChange={(coachId) => {
            dispatch({
              type: 'update',
              change: { coachId, coachIntroAcknowledged: false },
            });
          }}
          onIntroductionSatisfied={(coachId) => {
            dispatch({
              type: 'update',
              change: { coachId, coachIntroAcknowledged: true },
            });
          }}
          onConfirm={async (coach) => {
            haptic('success');
            dispatch({ type: 'coach', coach });
          }}
        />
      ) : (
        <OnboardingQuestionBody
          key={screen.id}
          draft={state.draft}
          part={screen.id}
          update={async (change) => {
            dispatch({ type: 'update', change });
          }}
          fieldError={(requirement) => (requirement === firstMissing ? missingError : null)}
          result={null}
          completionMissing={completionMissing}
          onEditMissing={editFirstMissing}
          onEditCompletionMissing={editFirstMissing}
          onReviewEdit={edit}
        />
      )}
    </OnboardingQuestionScreenFrame>
  );
}
