import { channel, isEmbeddedLaunch, updateId } from 'expo-updates';
import { Directory, Paths } from 'expo-file-system';
import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import { PostHogProvider } from 'posthog-react-native';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { ReminderLifecycle } from '@/features/reminders/ReminderLifecycle';
import { AuthBoundary } from '@/features/auth/AuthBoundary';
import { colors, fontFamily, glass } from '@/design/tokens';
import { posthog } from '@/config/posthog';
import '@/application/backgroundGpsTask';

/** expo-router has no automatic screen capture, so record each route change manually. */
function PostHogScreenTracker() {
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const paramsKey = JSON.stringify(params);
  useEffect(() => {
    if (!posthog) return;
    try { posthog.screen(pathname, JSON.parse(paramsKey) as Record<string, string | string[]>); } catch { /* analytics must never affect navigation */ }
  }, [pathname, paramsKey]);
  return null;
}

export default function RootLayout() {
  useEffect(() => {
    if (channel === 'tester') console.info('Torto tester update', isEmbeddedLaunch ? 'embedded' : updateId);
    try {
      const oldModels = new Directory(Paths.document, 'ai-models');
      if (oldModels.exists) oldModels.delete();
    } catch (error) { console.warn('Local model cleanup will retry on next launch.', error); }
  }, []);
  const [fontsLoaded] = useFonts({
    Inter: require('../../assets/fonts/Inter-Variable.ttf'),
    IBMPlexMono: require('../../assets/fonts/IBMPlexMono-Regular.ttf'),
    PixelifySans: require('../../assets/fonts/PixelifySans-Variable.ttf'),
  });

  if (!fontsLoaded) return null;

  const appTree = (
    <SafeAreaProvider>
      <AuthProvider><PostHogScreenTracker /><ReminderLifecycle /><AuthBoundary><Stack screenOptions={{ contentStyle: { backgroundColor: colors.canvas }, headerShadowVisible: false, headerTintColor: colors.ink, headerStyle: { backgroundColor: colors.canvas }, headerBackground: () => <View style={styles.header} />, headerTitleStyle: { color: colors.ink, fontFamily: fontFamily.body, fontWeight: '700' } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="workout/[sessionId]" options={{ title: 'Workout detail' }} />
        <Stack.Screen name="training/[sessionId]" options={{ title: 'Start workout' }} />
        <Stack.Screen name="run" options={{ headerShown: false }} />
        <Stack.Screen name="activity/[activityId]" options={{ headerShown: false }} />
        <Stack.Screen name="research-guided/[blockId]/[assignmentId]" options={{ title: 'Guided workout' }} />
        <Stack.Screen name="integrations/strava" options={{ title: 'Connected apps' }} />
        <Stack.Screen name="log/[sessionId]" options={{ title: 'Record activity' }} />
        <Stack.Screen name="onboarding/[step]" options={{ title: 'Onboarding' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="auth" options={{ title: 'Account' }} />
        <Stack.Screen name="profile" options={{ title: 'Profile' }} />
        <Stack.Screen name="plan-review" options={{ title: 'Plan review' }} />
        <Stack.Screen name="developer/training-lab" options={{ title: 'Training Lab' }} />
        <Stack.Screen name="developer/plan-generation-lab" options={{ title: 'Plan Generation Lab' }} />
        <Stack.Screen name="developer/talking-jett-lab" options={{ title: 'Talking Jett Lab' }} />
      </Stack></AuthBoundary></AuthProvider>
      <StatusBar style="light" />
    </SafeAreaProvider>
  );

  return posthog ? <PostHogProvider client={posthog}>{appTree}</PostHogProvider> : appTree;
}

const styles = StyleSheet.create({ header: { flex: 1, backgroundColor: colors.canvas, backgroundImage: glass.gradient } });
