import { Link, useRouter, useFocusEffect, type Href } from 'expo-router';
import { Fragment, useCallback, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, glass, spacing } from '@/design/tokens';
import { trackerColors as t } from '@/features/tracker/trackerTheme';
import { distanceUnit, formatTrackerDistance, formatTrackerPace, formatTrackerTime, paceUnit } from '@/features/tracker/trackerFormatting';
import { useTrackerUnits } from '@/features/tracker/useTrackerUnits';
import { AppText, Button, PageHeader, Screen } from '@/design/components';
import { ActivityReceipt, StateCard } from '@/features/execution/components';
import { useActivePlan } from '@/features/execution/useActivePlan';
import { useActivityHistory } from '@/features/history/useActivityHistory';
import { trackerOnly } from '@/config/productMode';
import { useTrackerHistory } from '@/features/tracker/useTrackerHistory';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import { PendingResearchCheckinCard } from '@/features/tracker/PendingResearchCheckinCard';
import { HistoryRoutePreview } from '@/features/tracker/HistoryRoutePreview';

const HISTORY_VIEWABILITY = { itemVisiblePercentThreshold: 1 };

function dateTime(timestamp: number) { return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp)); }

export default function HistoryScreen() { return trackerOnly ? <TrackerHistoryScreen /> : <LegacyHistoryScreen />; }

function TrackerHistoryScreen() {
  const router = useRouter();
  const history = useTrackerHistory();
  const coach = useSelectedCoach();
  const [focused, setFocused] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const [visibleIds, setVisibleIds] = useState<Set<string>>(new Set());
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: { item: { id: string }; isViewable: boolean }[] }) => setVisibleIds(new Set(viewableItems.filter(value => value.isViewable).map(value => value.item.id))), []);
  const viewport = useRef({ offset: 0, height: 0, footerTop: 0, footerHeight: 0 });
  const checkFooter = () => { const v = viewport.current; setFooterVisible(v.footerTop < v.offset + v.height && v.footerTop + v.footerHeight > v.offset); };
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const { units, status: unitsStatus } = useTrackerUnits();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const remove = async (id: string) => {
    if (deleting !== null) return;
    setDeleteError(null); setDeleting(id);
    try { await history.remove(id); }
    catch { setDeleteError('This activity could not be deleted. Try again.'); }
    finally { setDeleting(null); }
  };
  return <SafeAreaView edges={['left', 'right']} style={styles.safe}><StatusBar style="light" /><FlatList
    contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} scrollEventThrottle={128}
    data={history.status === 'ready' ? history.items : []} keyExtractor={item => item.id} initialNumToRender={3} windowSize={5}
    onViewableItemsChanged={onViewableItemsChanged} viewabilityConfig={HISTORY_VIEWABILITY}
    onLayout={event => { viewport.current.height = event.nativeEvent.layout.height; checkFooter(); }} onScroll={event => { viewport.current.offset = event.nativeEvent.contentOffset.y; checkFooter(); }}
    ListHeaderComponent={<View style={{ gap: spacing.md }}>
    <View style={styles.heading}><View style={styles.headingRow}><View style={styles.headingCopy}><AppText style={styles.eyebrow}>YOUR RECORD</AppText><AppText style={styles.title}>Saved activities</AppText></View><Pressable accessibilityRole="button" accessibilityLabel="Refresh activities" onPress={history.reload} style={({ pressed }) => [styles.refresh, pressed && styles.pressed]}><AppText style={styles.refreshText}>Refresh</AppText></Pressable></View><AppText style={styles.body}>Every run. Every walk. Your progress.</AppText></View>
    {unitsStatus === 'unavailable' && <AppText style={styles.note}>Unit preference could not be read. Distances currently use {distanceUnit(units)}.</AppText>}
    {deleteError && <AppText accessibilityRole="alert" style={styles.error}>{deleteError}</AppText>}
    {history.cloudUnavailable && <View style={styles.state}><AppText style={styles.stateTitle}>Older activities need internet</AppText><AppText style={styles.body}>Recent activities are still available on this phone. Connect to load older runs and walks.</AppText><Pressable accessibilityRole="button" onPress={history.reload} style={styles.retry}><AppText style={styles.retryText}>Try again</AppText></Pressable></View>}
    {history.status === 'loading' ? <View style={styles.state}><AppText accessibilityLiveRegion="polite" style={styles.body}>Opening saved activities…</AppText></View>
      : history.status === 'unavailable' ? <View style={styles.state}><AppText style={styles.stateTitle}>History unavailable</AppText><AppText style={styles.body}>Saved activities could not be loaded.</AppText><Pressable accessibilityRole="button" onPress={history.reload} style={styles.retry}><AppText style={styles.retryText}>Try again</AppText></Pressable></View>
        : <>{history.pendingCheckins.map(item => <PendingResearchCheckinCard key={`${item.activityId}:${item.assignmentId}`} checkin={item} />)}{history.items.length === 0 && !history.cloudUnavailable && <View style={styles.state}><AppText style={styles.stateTitle}>Your first finish starts here.</AppText><AppText style={styles.body}>Save a run or walk to see your distance, pace and kilometre splits here.</AppText><Pressable accessibilityRole="button" onPress={() => router.push('/run' as Href)} style={styles.retry}><AppText style={styles.retryText}>Start an activity</AppText></Pressable></View>}</>}
    </View>}
    renderItem={({ item }) => {
              const pace = item.distanceMeters !== null && item.distanceMeters > 0 && item.activeSeconds > 0 ? item.activeSeconds * 1000 / item.distanceMeters : null;
              return <View style={styles.activity}>
                <Pressable accessibilityRole="button" accessibilityLabel={`View ${item.mode} from ${dateTime(item.startedAtMs)}`} onPress={() => router.push({ pathname: '/activity/[activityId]', params: { activityId: item.id } } as Href)} style={({ pressed }) => [styles.activityBody, pressed && styles.pressed]}>
                  <View style={styles.cardHeading}><View style={styles.modeBadge}><AppText style={styles.modeBadgeText}>{item.mode === 'run' ? 'R' : 'W'}</AppText></View><View style={styles.cardTitle}><AppText style={styles.date}>{dateTime(item.startedAtMs)}</AppText><AppText style={styles.mode}>{item.mode === 'run' ? 'Run' : 'Walk'}</AppText></View><AppText style={styles.arrow}>↗</AppText></View>
                  <View style={styles.metrics}><View style={styles.metric}><AppText style={styles.note}>Distance · {distanceUnit(units)}</AppText><AppText numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>{formatTrackerDistance(item.distanceMeters, units)}</AppText></View><View style={styles.metric}><AppText style={styles.note}>Pace · {paceUnit(units)}</AppText><AppText numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>{formatTrackerPace(pace, units)}</AppText></View><View style={styles.metric}><AppText style={styles.note}>Active time</AppText><AppText numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>{formatTrackerTime(item.activeSeconds * 1000)}</AppText></View></View>
                  {visibleIds.has(item.id) && <HistoryRoutePreview id={item.id} storage={item.storage} metricVersion={item.metricVersion} />}
                  {item.completedKmSplits?.some(split => split.gpsCoverage === 'gaps') && <AppText style={styles.note}>Includes GPS gaps</AppText>}
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.mode} from ${dateTime(item.startedAtMs)}`} accessibilityState={{ disabled: deleting !== null }} disabled={deleting !== null} onPress={() => Alert.alert('Delete this activity?', 'This removes the saved activity and GPS data from your account.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void remove(item.id); } }])} style={({ pressed }) => [styles.delete, pressed && styles.pressed]}><AppText style={styles.deleteText}>{deleting === item.id ? 'Deleting…' : 'Delete activity'}</AppText></Pressable>
              </View>;
    }}
    ListFooterComponent={<View>    {coach && <View style={styles.coachFooter} onLayout={event => { viewport.current.footerTop = event.nativeEvent.layout.y; viewport.current.footerHeight = event.nativeEvent.layout.height; checkFooter(); }}>
      <View pointerEvents="none" style={styles.coach}><CoachRiveAnimation coach={coach} kind="waiting" active={focused && footerVisible} /></View>
      <Pressable accessibilityRole="button" onPress={() => router.push('/tracker' as Href)} style={({ pressed }) => [styles.bubble, pressed && styles.pressed]}><View pointerEvents="none" style={styles.bubbleTail} /><AppText style={styles.bubbleText}>Log in another activity →</AppText></Pressable>
    </View>}
</View>}
  /></SafeAreaView>;
}

function LegacyHistoryScreen() {
  const history = useActivityHistory(); const activePlan = useActivePlan(); const units = activePlan.data?.units ?? 'metric';
  if (history.status === 'loading') return <Screen><AppText variant="meta">OPENING RECORDED FACTS…</AppText></Screen>;
  if (history.status === 'unavailable') return <Screen><StateCard actionLabel="Try again" onAction={history.reload} title="History unavailable">Recorded activity facts could not be read from local storage.</StateCard></Screen>;
  return <Screen><PageHeader eyebrow="HISTORY · RECORDED FACTS" title="Training record" description="Completed work stays separate from its original prescription." />{history.logs.length === 0 ? <StateCard title="No activities recorded">History stays empty until a runner saves recorded facts.</StateCard> : history.logs.map((log) => <Fragment key={log.id}><ActivityReceipt log={log} units={units} />{log.sessionId && <Link href={{ pathname: '/log/[sessionId]', params: { sessionId: log.sessionId, corrects: log.id } } as unknown as Href} asChild><Button label="Correct this record" tone="secondary" accessibilityHint="Creates a new version without overwriting this receipt." /></Link>}</Fragment>)}</Screen>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: t.background, backgroundImage: glass.gradient }, content: { alignSelf: 'center', width: '100%', maxWidth: 760, flexGrow: 1, gap: spacing.md, padding: 20, paddingBottom: 20 },
  heading: { gap: spacing.xs, paddingTop: spacing.sm, paddingBottom: spacing.md }, headingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, headingCopy: { flex: 1, gap: spacing.xs }, refresh: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 14, backgroundColor: t.surface }, refreshText: { color: t.text, fontSize: 13, fontWeight: '700' }, eyebrow: { color: t.accent, fontSize: 10, fontWeight: '800', letterSpacing: 2 }, title: { color: t.text, fontSize: 34, fontWeight: '800', letterSpacing: -1 }, body: { color: t.muted, fontSize: 14, lineHeight: 21 }, note: { color: t.muted, fontSize: 11, lineHeight: 17 },
  activity: { backgroundColor: t.surface, borderRadius: 26, overflow: 'hidden' }, activityBody: { gap: spacing.md, padding: 20 }, cardHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs }, cardTitle: { flex: 1, gap: 5 }, modeBadge: { width: 42, height: 42, borderRadius: 21, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', marginRight: 5 }, modeBadgeText: { color: colors.onAccent, fontSize: 16, fontWeight: '800' }, mode: { color: t.text, fontSize: 17, fontWeight: '700' }, date: { color: t.muted, fontSize: 11, lineHeight: 17 }, arrow: { color: t.text, fontSize: 22 }, distanceRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs }, distance: { flexShrink: 1, minWidth: 0, color: t.text, fontSize: 42, lineHeight: 49, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -2 }, unit: { color: t.muted, fontSize: 18 }, metrics: { flexDirection: 'row', gap: spacing.sm }, metric: { flex: 1, minWidth: 0, gap: 4 }, metricValue: { color: t.text, fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  coachFooter: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 'auto', paddingTop: 28, minHeight: 190 }, coach: { height: 156, width: 104 }, bubble: { flex: 1, backgroundColor: t.surface, borderRadius: 28, padding: 20, marginBottom: 45, minHeight: 70, justifyContent: 'center' }, bubbleText: { color: t.text, fontSize: 16, lineHeight: 23, fontWeight: '600' }, bubbleTail: { position: 'absolute', left: -12, bottom: 18, borderTopWidth: 12, borderBottomWidth: 4, borderRightWidth: 16, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderRightColor: t.surface },
  delete: { minHeight: 48, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border, justifyContent: 'center' }, deleteText: { color: t.danger, fontSize: 12, fontWeight: '600' }, pressed: { opacity: 0.72 },
  state: { backgroundColor: t.surface, borderRadius: 26, gap: spacing.md, padding: spacing.lg }, stateTitle: { color: t.text, fontSize: 21, fontWeight: '700' }, retry: { backgroundColor: t.accent, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md }, retryText: { color: colors.onAccent, fontSize: 14, fontWeight: '800' }, error: { color: t.danger, fontSize: 14 },
});
