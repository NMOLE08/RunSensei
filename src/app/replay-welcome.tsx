import { router, type Href } from 'expo-router';
import { WelcomeScreen } from '@/features/auth/WelcomeScreen';

function returnToSettings() {
  if (router.canGoBack()) router.back();
  else router.replace('/settings' as Href);
}

export default function ReplayWelcomeScreen() {
  return <WelcomeScreen onExit={returnToSettings} />;
}
