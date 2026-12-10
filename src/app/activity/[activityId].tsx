import { useRouter, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { openTrackerHistoryItem, type TrackerHistoryItem } from '@/application/trackerHistory';
import { AppText } from '@/design/components';
import { colors, glass, spacing } from '@/design/tokens';
import { ActivitySummary } from '@/features/tracker/ActivitySummary';
import { trackerColors as t } from '@/features/tracker/trackerTheme';
import { useTrackerUnits } from '@/features/tracker/useTrackerUnits';

export default function SavedActivityScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ activityId: string }>();
  const id = Array.isArray(params.activityId) ? params.activityId[0] : params.activityId;
  const { units } = useTrackerUnits();
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'unavailable'; activity: TrackerHistoryItem | null }>({ status: 'loading', activity: null });
  useFocusEffect(useCallback(() => {
    let active = true;
    setState({ status: 'loading', activity: null });
    // The service resolves the active owner before loading any saved records.
    void openTrackerHistoryItem(id).then(activity => { if (active) setState({ status: 'ready', activity }); }).catch(() => { if (active) setState({ status: 'unavailable', activity: null }); });
    return () => { active = false; };
  // The retry revision intentionally replaces the focused request and cancels its predecessor.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, retry]));
  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.safe}>
    <StatusBar style="light" />
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.toolbar}><Pressable accessibilityRole="button" accessibilityLabel="Back to saved activities" onPress={() => router.replace('/history' as Href)} style={({ pressed }) => [styles.back, pressed && styles.pressed]}><AppText style={styles.backText}>‹</AppText></Pressable><AppText style={styles.toolbarLabel}>ACTIVITY</AppText></View>
      {state.status === 'loading' ? <AppText style={styles.body} accessibilityLiveRegion="polite">Opening saved activity…</AppText>
        : state.status === 'unavailable' ? <View style={styles.message}><AppText style={styles.title}>Activity unavailable</AppText><AppText style={styles.body}>This activity could not be loaded from the phone or cloud. Connect to the internet and try again.</AppText><Action label="Try again" onPress={() => setRetry(value => value + 1)} /></View>
          : state.activity ? <ActivitySummary activity={state.activity} units={units} />
            : <View style={styles.message}><AppText style={styles.title}>Activity not found</AppText><AppText style={styles.body}>This activity is unavailable in the current account. It may have been removed.</AppText></View>}
      <Action label="Back to activities" onPress={() => router.replace('/history' as Href)} />
    </ScrollView>
  </SafeAreaView>;
}

function Action({ label, onPress }: { label: string; onPress: () => void }) { return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.pressed]}><AppText style={styles.actionText}>{label}</AppText></Pressable>; }

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: t.background, backgroundImage: glass.gradient }, content: { gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl, maxWidth: 760, width: '100%', alignSelf: 'center' }, toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md }, back: { width: 48, minHeight: 48, borderRadius: 24, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }, backText: { color: t.text, fontSize: 32, lineHeight: 36 }, toolbarLabel: { color: t.muted, fontSize: 10, fontWeight: '700', letterSpacing: 2 }, message: { backgroundColor: t.surface, borderRadius: 24, gap: spacing.sm, padding: spacing.lg }, title: { color: t.text, fontSize: 24, fontWeight: '700' }, body: { color: t.muted, fontSize: 15, lineHeight: 23 }, action: { borderRadius: 18, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', minHeight: 52, padding: spacing.md }, actionText: { color: colors.onAccent, fontSize: 15, fontWeight: '800' }, pressed: { opacity: 0.75 } });
