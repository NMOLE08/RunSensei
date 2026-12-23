import type { ComponentProps } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import type { FitnessAssessmentDraft } from '@/domain/assessment/types';
import { TrainingDayAction } from './TrainingWeek';
import { JourneyFrame } from './JourneyFrame';
import { journeyHeader } from './journeyPresentation';
import type { OnboardingQuestionScreen, OnboardingFlowMode } from './questionFlow';

type Props = Omit<ComponentProps<typeof JourneyFrame>, 'title' | 'description' | 'chapter' | 'bottomArt'> & {
  screen: OnboardingQuestionScreen;
  context: OnboardingFlowMode;
  draft: FitnessAssessmentDraft;
};
export function OnboardingQuestionScreenFrame({ screen, context, draft, continueLabel, ...props }: Props) {
  const { action, title, description } = journeyHeader(screen, draft);
  const profile = context === 'training_profile';
  const label = !profile && continueLabel === 'Continue' ? action : continueLabel;
  const dayAction = screen.id === 'availability-days' && props.onContinue
    ? { onPress: props.onContinue, disabled: !!props.continueDisabled, label: label ?? 'Continue' }
    : null;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FCFAF6' }}>
      <StatusBar style="dark" />
      <JourneyFrame
        {...props}
        onContinue={dayAction ? undefined : props.onContinue}
        chapter={profile ? 'Training profile' : undefined}
        title={title}
        description={description}
        bottomArt={
          !profile && screen.id === 'running-context' ? (
            <CoachRiveAnimation coach="jett" kind="onboardingNotes" />
          ) : !profile && screen.id === 'goal-dates' ? (
            <CoachRiveAnimation coach="moss" kind="onboardingNotes" />
          ) : undefined
        }
        continueLabel={label}
      >
        <TrainingDayAction.Provider value={dayAction}>{props.children}</TrainingDayAction.Provider>
      </JourneyFrame>
    </SafeAreaView>
  );
}
