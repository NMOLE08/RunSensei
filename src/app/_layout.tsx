import { loadHaptics } from '@/services/haptics';
import { MotionEnabled, useSystemMotion } from '@/design/Motion';
import * as Sentry from '@sentry/react-native';
import { sentryEnabled } from '@/services/telemetry/initialize';
import { channel, isEmbeddedLaunch, updateId } from 'expo-updates';
import { Directory, Paths } from 'expo-file-system';
import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { ReminderLifecycle } from '@/features/reminders/ReminderLifecycle';
import { AuthBoundary } from '@/features/auth/AuthBoundary';
import { AppUpdatePrompt } from '@/features/updates/AppUpdatePrompt';
import { colors, fontFamily, glass } from '@/design/tokens';
import '@/application/backgroundGpsTask';

function RootLayout() {
  const motion = useSystemMotion();
  useEffect(() => {
    void loadHaptics();
    if (channel === 'tester') console.info('Torto tester update', isEmbeddedLaunch ? 'embedded' : updateId);
    try {
      const oldModels = new Directory(Paths.document, 'ai-models');
      if (oldModels.exists) oldModels.delete();
    } catch (error) { console.warn('Local model cleanup will retry on next launch.', error); }
  }, []);
  const [fontsLoaded] = useFonts({
    [fontFamily.regular]: require('../../assets/fonts/BeVietnamPro-Regular.ttf'),
    [fontFamily.medium]: require('../../assets/fonts/BeVietnamPro-Medium.ttf'),
    [fontFamily.semiBold]: require('../../assets/fonts/BeVietnamPro-SemiBold.ttf'),
    [fontFamily.bold]: require('../../assets/fonts/BeVietnamPro-Bold.ttf'),
  });

  if (!fontsLoaded) return null;

  return (
    <MotionEnabled.Provider value={motion}>
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider><ReminderLifecycle /><AuthBoundary><Stack screenOptions={{ animation: motion ? 'default' : 'none', contentStyle: { backgroundColor: colors.canvas }, headerShadowVisible: false, headerTintColor: colors.ink, headerStyle: { backgroundColor: colors.canvas }, headerBackground: () => <View style={styles.header} />, headerTitleStyle: { color: colors.ink, fontFamily: fontFamily.semiBold } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="workout/[sessionId]" options={{ title: 'Workout detail' }} />
        <Stack.Screen name="training/[sessionId]" options={{ title: 'Start workout' }} />
        <Stack.Screen name="run" options={{ animation: motion ? 'fade_from_bottom' : 'none', headerShown: false }} />
        <Stack.Screen name="activity/[activityId]" options={{ headerShown: false }} />
        <Stack.Screen name="research-guided/[blockId]/[assignmentId]" options={{ title: 'Guided workout' }} />
        <Stack.Screen name="integrations/strava" options={{ title: 'Connected apps' }} />
        <Stack.Screen name="log/[sessionId]" options={{ title: 'Record activity' }} />
        <Stack.Screen name="onboarding/[step]" options={{ animation: motion ? 'fade' : 'none', headerShown: false, statusBarStyle: 'dark', contentStyle: {backgroundColor: '#FCFAF6'} }} />
        <Stack.Screen name="onboarding-paywall" options={{ animation: motion ? 'fade' : 'none', headerShown: false, gestureEnabled: false, statusBarStyle: 'dark', contentStyle: { backgroundColor: '#FCFAF6' } }} />
        <Stack.Screen name="membership" options={{ animation: motion ? 'fade' : 'none', headerShown: false, statusBarStyle: 'dark', contentStyle: { backgroundColor: '#FCFAF6' } }} />
        <Stack.Screen name="replay-welcome" options={{ animation: motion ? 'slide_from_bottom' : 'none', headerShown: false, statusBarStyle: 'dark', contentStyle: { backgroundColor: '#FCFAF6' } }} />
        <Stack.Screen name="replay-onboarding" options={{ animation: motion ? 'slide_from_bottom' : 'none', headerShown: false, statusBarStyle: 'dark', contentStyle: { backgroundColor: '#FCFAF6' } }} />
        <Stack.Screen name="settings" options={{ ...accountHeader, title: 'Settings' }} />
        <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false, statusBarStyle: 'dark', contentStyle: { backgroundColor: '#FCFAF6' } }} />
        <Stack.Screen name="auth" options={{ headerShown: false, statusBarStyle: 'dark' }} />
        <Stack.Screen name="reset-password" options={{ headerShown: false, statusBarStyle: 'dark' }} />
        <Stack.Screen name="chat" options={{ headerShown: false, statusBarStyle: 'dark', contentStyle: { backgroundColor: '#FCFAF6' } }} />
        <Stack.Screen name="profile" options={{ ...accountHeader, title: 'Profile' }} />
        <Stack.Screen name="plan-review" options={{ title: 'Plan review' }} />
        <Stack.Screen name="developer/training-lab" options={{ title: 'Training Lab' }} />
        <Stack.Screen name="developer/plan-generation-lab" options={{ title: 'Plan Generation Lab' }} />
        <Stack.Screen name="developer/talking-jett-lab" options={{ title: 'Talking Jett Lab' }} />
      </Stack></AuthBoundary></AuthProvider>
      <AppUpdatePrompt />
    </SafeAreaProvider>
    </MotionEnabled.Provider>
  );
}

export default sentryEnabled ? Sentry.wrap(RootLayout) : RootLayout;

const styles = StyleSheet.create({ header: { flex: 1, backgroundColor: colors.canvas, backgroundImage: glass.gradient } });

const accountHeader = {
  headerTintColor: '#B74108', statusBarStyle: 'dark',
  headerStyle: { backgroundColor: '#FCFAF6' },
  headerBackground: () => <View style={{ flex: 1, backgroundColor: '#FCFAF6' }} />,
  headerTitleStyle: { color: '#241F1B', fontFamily: fontFamily.semiBold, fontSize: 22 },
} as const;
