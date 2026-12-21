import { NewUserTour } from '@/features/onboarding/NewUserTour';
import { useAuth } from '@/features/auth/AuthProvider';
import { trackEvent } from '@/services/telemetry/events';
import { Link, Tabs, usePathname, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/design/components';
import { AnimatedIcon } from '@/design/AnimatedIcon';
import { colors, elevation, fontFamily, glass } from '@/design/tokens';
import { trackerOnly } from '@/config/productMode';

const mainTabs = [
  ['/', 'home'],
  ['/tracker', 'tracker'],
  ['/plan', 'plan'],
  ['/history', 'history'],
] as const;

export default function TabLayout() {
  const pathname = usePathname();
  const trackerActive = pathname === '/tracker';
  const lightTabs = pathname === '/' || trackerActive;
  useEffect(() => {
    const tab = mainTabs.find(([path]) => path === pathname)?.[1];
    if (tab) trackEvent('main_tab_viewed', { tab });
  }, [pathname]);
  const { status, user, onboarding } = useAuth();
  const insets = useSafeAreaInsets();
  const [iconTrigger, setIconTrigger] = useState<Record<'index' | 'tracker' | 'plan' | 'history', number>>({ index: 0, tracker: 0, plan: 0, history: 0 });
  const animateTab = (name: 'index' | 'tracker' | 'plan' | 'history') => () => setIconTrigger((current) => ({ ...current, [name]: current[name] + 1 }));
  return (
    <View style={[styles.shell, lightTabs && styles.homeShell]}><Tabs screenOptions={{
      sceneStyle: { backgroundColor: colors.canvas },
      headerShadowVisible: false,
      tabBarHideOnKeyboard: true,
      headerStyle: { backgroundColor: colors.canvas },
      headerBackground: () => <View style={[styles.header, trackerActive && styles.homeShell]} />,
      headerTitleStyle: { color: trackerActive ? '#241F1B' : colors.ink, fontFamily: trackerActive ? undefined : fontFamily.body, fontSize: 26, fontWeight: '800' },
      tabBarActiveTintColor: lightTabs ? '#BB400C' : glass.accent,
      tabBarInactiveTintColor: lightTabs ? '#68635D' : colors.mutedInk,
      tabBarLabelStyle: { fontFamily: fontFamily.body, fontSize: 12, fontWeight: '700', marginTop: 1 },
      tabBarStyle: [styles.tabs, { marginBottom: insets.bottom + 4 }], tabBarBackground: () => <View pointerEvents="none" style={[styles.tabGlass, lightTabs && styles.homeTabs]} />,
      headerRightContainerStyle: { paddingRight: 16 },
      headerRight: () => <View style={{ alignItems: 'center', flexDirection: 'row', gap: 14 }}><Link href={'/profile' as Href} asChild><Pressable accessibilityLabel="Open profile" accessibilityRole="button" hitSlop={12} style={{ alignItems: 'center', backgroundColor: trackerActive ? '#FFFFFF' : glass.surface, borderWidth: 1, borderColor: trackerActive ? '#E8E3DD' : glass.edge, borderRadius: 18, height: 38, justifyContent: 'center', width: 38 }}><AnimatedIcon name="profile" size={25} /></Pressable></Link><Link href="/settings" asChild><Pressable accessibilityLabel="Open settings" accessibilityRole="button" hitSlop={12} style={{ alignItems: 'center', backgroundColor: trackerActive ? '#FFFFFF' : glass.surface, borderWidth: 1, borderColor: trackerActive ? '#E8E3DD' : glass.edge, borderRadius: 18, height: 38, justifyContent: 'center', width: 38 }}><AppText style={[{ fontSize: 21 }, trackerActive && { color: '#241F1B' }]}>⚙</AppText></Pressable></Link></View>,
      headerTitleAlign: 'left',
    }}>
      <Tabs.Screen name="index" listeners={{ tabPress: animateTab('index') }} options={{ title: trackerOnly ? 'Home' : 'Today', headerShown: !trackerOnly, tabBarIcon: ({ focused }) => <AnimatedIcon name="home" active={focused} trigger={iconTrigger.index} /> }} />
      <Tabs.Screen name="tracker" listeners={{ tabPress: animateTab('tracker') }} options={{ title: 'Tracker', tabBarIcon: ({ focused }) => <AnimatedIcon name="walk" active={focused} trigger={iconTrigger.tracker} /> }} />
      <Tabs.Screen name="plan" listeners={{ tabPress: animateTab('plan') }} options={{ title: 'Plan', tabBarIcon: ({ focused }) => <AnimatedIcon name="calendar" active={focused} trigger={iconTrigger.plan} /> }} />
      <Tabs.Screen name="history" listeners={{ tabPress: animateTab('history') }} options={{ title: 'History', tabBarIcon: ({ focused }) => <AnimatedIcon name="clock" active={focused} trigger={iconTrigger.history} /> }} />
    </Tabs>
      {status === 'ready' && user && onboarding?.status === 'completed' && <NewUserTour key={user.id} ownerId={user.id} />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flex: 1, backgroundColor: colors.canvas, backgroundImage: glass.gradient },
  homeShell: { backgroundColor: '#FCFAF6', backgroundImage: 'none' },
  homeTabs: { backgroundColor: '#FFFFFF', borderColor: '#E8E3DD', backgroundImage: 'none' },
  shell: { flex: 1, backgroundColor: colors.canvas, backgroundImage: glass.gradient },
  tabs: { ...elevation.floating, backgroundColor: 'transparent', borderTopWidth: 0, marginHorizontal: 10, marginBottom: 5, borderRadius: 25, height: 76, paddingBottom: 8, paddingTop: 6 },
  tabGlass: { ...StyleSheet.absoluteFill, borderRadius: 25, borderWidth: 1, borderColor: glass.edge, borderTopColor: glass.highlight, backgroundColor: glass.surface, backgroundImage: glass.sheen },
});
