import { haptic } from '@/services/haptics';
import { StatusBar } from 'expo-status-bar';
import { NewUserTour } from '@/features/onboarding/NewUserTour';
import { useAuth } from '@/features/auth/AuthProvider';
import { trackEvent } from '@/services/telemetry/events';
import { Link, Tabs, usePathname, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/design/components';
import { AnimatedIcon } from '@/design/AnimatedIcon';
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
      headerRight: () => <View style={{ alignItems: 'center', flexDirection: 'row', gap: 14 }}><Link href={'/profile' as Href} asChild><Pressable accessibilityLabel="Open profile" accessibilityRole="button" hitSlop={12} style={{ alignItems: 'center', backgroundColor: lightHeader ? '#FFFFFF' : glass.surface, borderWidth: 1, borderColor: lightHeader ? '#E8E3DD' : glass.edge, borderRadius: 18, height: 38, justifyContent: 'center', width: 38 }}><AnimatedIcon name="profile" size={25} /></Pressable></Link><Link href="/settings" asChild><Pressable accessibilityLabel="Open settings" accessibilityRole="button" hitSlop={12} style={{ alignItems: 'center', backgroundColor: lightHeader ? '#FFFFFF' : glass.surface, borderWidth: 1, borderColor: lightHeader ? '#E8E3DD' : glass.edge, borderRadius: 18, height: 38, justifyContent: 'center', width: 38 }}><AppText style={[{ fontSize: 21 }, lightHeader && { color: '#241F1B' }]}>⚙</AppText></Pressable></Link></View>,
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
  header: { flex: 1, backgroundColor: colors.canvas, backgroundImage: glass.gradient },
  homeShell: { backgroundColor: '#FCFAF6', backgroundImage: 'none' },
  shell: { flex: 1, backgroundColor: colors.canvas, backgroundImage: glass.gradient },
});
