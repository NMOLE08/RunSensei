import type { ComponentProps } from 'react';
import { useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import type { FitnessAssessmentDraft } from '@/domain/assessment/types';
import { JourneyFrame } from './JourneyFrame';
import { journeyHeader } from './journeyPresentation';
import type { OnboardingQuestionScreen, OnboardingFlowMode } from './questionFlow';

type Props = Omit<ComponentProps<typeof JourneyFrame>, 'title' | 'description' | 'chapter' | 'bottomArt'> & {
  screen: OnboardingQuestionScreen;
  context: OnboardingFlowMode;
  draft: FitnessAssessmentDraft;
};
export function OnboardingQuestionScreenFrame({ screen, context, draft, continueLabel, ...props }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const { action, title, description } = journeyHeader(screen, draft);
  const profile = context === 'training_profile';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FCFAF6' }}>
      <StatusBar style="dark" />
      <JourneyFrame
        {...props}
        chapter={profile ? 'Training profile' : undefined}
        title={title}
        description={description}
        aside={
          !profile &&
          screen.id === 'running-context' &&
          width >= 350 &&
          fontScale <= 1.15 && <CoachRiveAnimation coach="jett" kind="onboardingNotes" />
        }
        bottomArt={
          !profile && screen.id === 'goal-dates' && <CoachRiveAnimation coach="moss" kind="onboardingNotes" />
        }
        continueLabel={!profile && continueLabel === 'Continue' ? action : continueLabel}
      />
    </SafeAreaView>
  );
}
