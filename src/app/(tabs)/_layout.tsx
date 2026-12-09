import { Link, Tabs, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/design/components';
import { AnimatedIcon } from '@/design/AnimatedIcon';
import { trackerOnly } from '@/config/productMode';
import { colors, elevation, fontFamily, radius, spacing } from '@/design/tokens';

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const [iconTrigger, setIconTrigger] = useState<Record<'index' | 'tracker' | 'plan' | 'history', number>>({ index: 0, tracker: 0, plan: 0, history: 0 });
  const animateTab = (name: 'index' | 'tracker' | 'plan' | 'history') => () => setIconTrigger((current) => ({ ...current, [name]: current[name] + 1 }));
  return (
    <Tabs screenOptions={{
      sceneStyle: { backgroundColor: colors.canvas },
      headerShadowVisible: false,
      headerStyle: { backgroundColor: colors.canvas },
      headerTitleStyle: { color: colors.ink, fontFamily: fontFamily.body, fontSize: 26, fontWeight: '800' },
      tabBarActiveTintColor: colors.coral,
      tabBarInactiveTintColor: colors.mutedInk,
      tabBarLabelStyle: { fontFamily: fontFamily.body, fontSize: 12, fontWeight: '700', marginTop: 1 },
      tabBarStyle: {
        ...elevation.floating,
        backgroundColor: colors.surface,
        borderRadius: radius.large,
        borderTopWidth: 0,
        height: 64,
        marginBottom: insets.bottom + spacing.xs,
        marginHorizontal: spacing.sm,
        paddingBottom: spacing.xxs,
        paddingTop: spacing.xxs,
      },
      headerRightContainerStyle: { paddingRight: 16 },
      headerRight: () => <View style={{ alignItems: 'center', flexDirection: 'row', gap: 14 }}><Link href={'/profile' as Href} asChild><Pressable accessibilityLabel="Open profile" accessibilityRole="button" hitSlop={12} style={{ alignItems: 'center', backgroundColor: colors.surface, borderRadius: 18, height: 38, justifyContent: 'center', width: 38 }}><AnimatedIcon name="profile" size={25} /></Pressable></Link><Link href="/settings" asChild><Pressable accessibilityLabel="Open settings" accessibilityRole="button" hitSlop={12} style={{ alignItems: 'center', backgroundColor: colors.surface, borderRadius: 18, height: 38, justifyContent: 'center', width: 38 }}><AppText style={{ fontSize: 21 }}>⚙</AppText></Pressable></Link></View>,
      headerTitleAlign: 'left',
    }}>
      <Tabs.Screen name="index" listeners={{ tabPress: animateTab('index') }} options={{ title: trackerOnly ? 'Home' : 'Today', tabBarIcon: ({ focused }) => <AnimatedIcon name="home" active={focused} trigger={iconTrigger.index} /> }} />
      <Tabs.Screen name="tracker" listeners={{ tabPress: animateTab('tracker') }} options={{ title: 'Tracker', tabBarIcon: ({ focused }) => <AnimatedIcon name="walk" active={focused} trigger={iconTrigger.tracker} /> }} />
      <Tabs.Screen name="plan" listeners={{ tabPress: animateTab('plan') }} options={{ title: 'Plan', tabBarIcon: ({ focused }) => <AnimatedIcon name="calendar" active={focused} trigger={iconTrigger.plan} /> }} />
      <Tabs.Screen name="history" listeners={{ tabPress: animateTab('history') }} options={{ title: 'History', tabBarIcon: ({ focused }) => <AnimatedIcon name="clock" active={focused} trigger={iconTrigger.history} /> }} />
      <Tabs.Screen name="chat" options={{ title: 'Chat', tabBarIcon: ({ focused }) => <AnimatedIcon name="chat" active={focused} /> }} />
    </Tabs>
  );
}
