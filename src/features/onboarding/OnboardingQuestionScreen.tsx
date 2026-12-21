import type { ComponentProps } from 'react';
import { useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import type { FitnessAssessmentDraft } from '@/domain/assessment/types';
import { JourneyFrame } from './JourneyFrame';
import { journeyHeader } from './journeyPresentation';
import type { OnboardingQuestionScreen, OnboardingFlowMode } from './questionFlow';

type Props = Omit<ComponentProps<typeof JourneyFrame>, 'title' | 'description' | 'chapter'> & {
  screen: OnboardingQuestionScreen;
  context: OnboardingFlowMode;
  draft: FitnessAssessmentDraft;
};
export function OnboardingQuestionScreenFrame({ screen, context, draft, continueLabel, ...props }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const noteCoach = screen.id === 'goal-dates' ? 'moss' : screen.id === 'running-context' ? 'jett' : null;
  const { chapter, action, title, description } = journeyHeader(screen, draft);
  const profile = context === 'training_profile';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FCFAF6' }}>
      <StatusBar style="dark" />
      <JourneyFrame
        {...props}
        chapter={profile ? 'Training profile' : chapter}
        title={title}
        description={description}
        aside={
          !profile &&
          noteCoach &&
          width >= 350 &&
          fontScale <= 1.15 && <CoachRiveAnimation coach={noteCoach} kind="onboardingNotes" />
        }
        continueLabel={!profile && continueLabel === 'Continue' ? action : continueLabel}
      />
    </SafeAreaView>
  );
}
