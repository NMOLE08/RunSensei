import { MotionPressable, useMotionEnabled } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import { StatusBar } from 'expo-status-bar';
import { NewUserTour } from '@/features/onboarding/NewUserTour';
import { useAuth } from '@/features/auth/AuthProvider';
import { trackEvent } from '@/services/telemetry/events';
import { Link, Tabs, usePathname, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/design/components';
import { dockIcon, dockOptions } from '@/design/NavigationDock';
import { colors, fontFamily, glass } from '@/design/tokens';
import { trackerOnly } from '@/config/productMode';

const mainTabs = [
  ['/', 'home'],
  ['/tracker', 'tracker'],
  ['/plan', 'plan'],
  ['/history', 'history'],
] as const;

export default function TabLayout() {
  const motion = useMotionEnabled();
  const pathname = usePathname();
  const historyActive = trackerOnly && pathname === '/history';
  const lightHeader = historyActive || pathname === '/tracker' || pathname === '/plan';
  const lightTabs = pathname === '/' || lightHeader;
  useEffect(() => {
    const tab = mainTabs.find(([path]) => path === pathname)?.[1];
    if (tab) trackEvent('main_tab_viewed', { tab });
  }, [pathname]);
  const { status, user, onboarding } = useAuth();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.shell, lightTabs && styles.homeShell]}>
      {(historyActive || pathname === '/plan') && <StatusBar style="dark" />}
      <Tabs screenListeners={({ navigation }) => ({
      tabPress: () => { if (!navigation.isFocused()) haptic('selection'); },
    })} screenOptions={{
      animation: motion ? 'fade' : 'none',
      transitionSpec: motion ? { animation: 'timing', config: { duration: 160 } } : undefined,
      sceneStyle: { backgroundColor: colors.canvas },
      headerShadowVisible: false,
      tabBarHideOnKeyboard: true,
      headerStyle: { backgroundColor: colors.canvas },
      headerBackground: () => <View style={[styles.header, lightHeader && styles.homeShell]} />,
      headerTitleStyle: { color: lightHeader ? '#241F1B' : colors.ink, fontFamily: lightHeader ? undefined : fontFamily.body, fontSize: 26, fontWeight: '800' },
      ...dockOptions,
      tabBarStyle: [dockOptions.tabBarStyle, {
        marginBottom: insets.bottom + 6,
        paddingHorizontal: Math.max(insets.left, insets.right) + 5,
        paddingBottom: 5,
        paddingTop: 5,
      }],
      headerRightContainerStyle: { paddingRight: 16 },
      headerRight: () => (
        <View style={styles.tools}>
          <Link href={'/profile' as Href} asChild>
            <MotionPressable accessibilityLabel="Open profile" accessibilityRole="button" style={styles.tool}>
              <Image accessible={false} source={require('../../design/icons/profile.png')} style={styles.profileIcon} />
            </MotionPressable>
          </Link>
          <Link href="/settings" asChild>
            <MotionPressable accessibilityLabel="Open settings" accessibilityRole="button" style={styles.tool}>
              <AppText style={styles.gear}>⚙</AppText>
            </MotionPressable>
          </Link>
        </View>
      ),
      headerTitleAlign: 'left',
    }}>
      <Tabs.Screen name="index" options={{ title: trackerOnly ? 'Home' : 'Today', headerShown: !trackerOnly, tabBarIcon: dockIcon('home') }} />
      <Tabs.Screen name="tracker" options={{ title: 'Tracker', tabBarIcon: dockIcon('tracker') }} />
      <Tabs.Screen name="plan" options={{ title: 'Plan', tabBarIcon: dockIcon('plan') }} />
      <Tabs.Screen name="history" options={{ title: 'History', tabBarIcon: dockIcon('history') }} />
    </Tabs>
      {status === 'ready' && user && onboarding?.status === 'completed' && <NewUserTour key={user.id} ownerId={user.id} />}
    </View>
  );
}

const styles = StyleSheet.create({
  // Match the coach Home toolbar in torto-coach/style.css and index.html.
  tools: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  tool: {
    alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.88)', borderWidth: 1, borderColor: '#EAE4DA',
    boxShadow: '0px 1px 2px rgba(32,31,28,0.04)',
  },
  profileIcon: { width: 21, height: 21, tintColor: '#201F1C' },
  gear: { fontSize: 21, color: '#201F1C' },
  header: { flex: 1, backgroundColor: colors.canvas, backgroundImage: glass.gradient },
  homeShell: { backgroundColor: '#FCFAF6', backgroundImage: 'none' },
  shell: { flex: 1, backgroundColor: colors.canvas, backgroundImage: glass.gradient },
});
