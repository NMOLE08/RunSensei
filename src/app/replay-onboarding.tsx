import { router, type Href } from 'expo-router';
import { OnboardingReplay } from '@/features/onboarding/OnboardingReplay';

function returnToSettings() {
  if (router.canGoBack()) router.back();
  else router.replace('/settings' as Href);
}

export default function ReplayOnboardingScreen() {
  return <OnboardingReplay onExit={returnToSettings} />;
}
