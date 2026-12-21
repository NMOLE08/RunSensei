import { haptic } from '@/services/haptics';
import { HistoryRoutePreview } from '@/features/tracker/HistoryRoutePreview';
import { Link, useFocusEffect, useRouter, type Href } from 'expo-router';
import { Fragment, useCallback, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActivityTile } from '@/features/history/ActivityTile';
import { HistoryOverview, type Filter } from '@/features/history/HistoryOverview';
import { historySummary } from '@/features/history/historySummary';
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

const historyViewability = { itemVisiblePercentThreshold: 1 };

function dateTime(timestamp: number) { return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp)); }

export default function HistoryScreen() { return trackerOnly ? <TrackerHistoryScreen /> : <LegacyHistoryScreen />; }

function TrackerHistoryScreen() {
  const router = useRouter();
  const history = useTrackerHistory();
  const [filter, setFilter] = useState<Filter>('all');
  const activities = useMemo(() => filter === 'all' ? history.items : history.items.filter(item => item.mode === filter), [history.items, filter]);
  const summary = useMemo(() => historySummary(activities, new Date()), [activities]);
  const coach = useSelectedCoach();
  const [focused, setFocused] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const [visibleActivities, setVisibleActivities] = useState<Set<string>>(new Set());
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: { key: string; isViewable: boolean }[] }) => {
    setVisibleActivities(new Set(viewableItems.flatMap(token => token.key && token.isViewable ? [token.key] : [])));
  }, []);
  const viewport = useRef({ offset: 0, height: 0, contentHeight: 0, footerHeight: 0 });
  const checkFooter = () => {
    const { offset, height, contentHeight, footerHeight } = viewport.current;
    const bottom = contentHeight - 20;
    setFooterVisible(contentHeight > 0 && footerHeight > 0 && bottom - footerHeight < offset + height && bottom > offset);
  };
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
  return <SafeAreaView edges={['left', 'right']} style={styles.safe}>
    <FlatList
      data={history.status === 'ready' ? activities : []}
      keyExtractor={item => item.id}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      onViewableItemsChanged={onViewableItemsChanged}
      viewabilityConfig={historyViewability}
      scrollEventThrottle={32}
      onLayout={event => { viewport.current.height = event.nativeEvent.layout.height; checkFooter(); }}
      onScroll={event => { viewport.current.offset = event.nativeEvent.contentOffset.y; checkFooter(); }}
      onContentSizeChange={(_, height) => { viewport.current.contentHeight = height; checkFooter(); }}
      ListHeaderComponent={<View style={styles.historyHeader}>
        {unitsStatus === 'unavailable' && <AppText style={styles.note}>Unit preference could not be read. Distances currently use {distanceUnit(units)}.</AppText>}
        {deleteError && <AppText accessibilityRole="alert" style={styles.error}>{deleteError}</AppText>}
        {history.status === 'ready' && history.cloudUnavailable && <View style={styles.state}><AppText style={styles.stateTitle}>Older activities need internet</AppText><AppText style={styles.body}>Recent activities are still available on this phone. Connect to load older runs and walks.</AppText><Pressable accessibilityRole="button" onPress={history.reload} style={styles.retry}><AppText style={styles.retryText}>Try again</AppText></Pressable></View>}
        {history.status === 'loading' ? <View style={styles.state}><AppText accessibilityLiveRegion="polite" style={styles.body}>Opening saved activities…</AppText></View>
          : history.status === 'unavailable' ? <View style={styles.state}><AppText style={styles.stateTitle}>History unavailable</AppText><AppText style={styles.body}>Saved activities could not be loaded.</AppText><Pressable accessibilityRole="button" onPress={history.reload} style={styles.retry}><AppText style={styles.retryText}>Try again</AppText></Pressable></View>
        : <>
          {history.pendingCheckins.map(item => <PendingResearchCheckinCard key={`${item.activityId}:${item.assignmentId}`} checkin={item} />)}
          {history.items.length > 0 && <HistoryOverview
            days={summary.days.map(({ date, meters, measured, count }) => ({
              day: date.toLocaleDateString(undefined, { weekday: 'narrow' }),
              meters,
              label: `${date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ${count && !measured ? 'Timer only' : formatTrackerDistance(meters, units) + ' ' + distanceUnit(units)}`,
            }))}
            distance={formatTrackerDistance(summary.meters, units)}
            unit={distanceUnit(units)}
            time={formatTrackerTime(summary.seconds * 1000)}
            count={summary.count}
            filter={filter}
            onFilter={next => { if (next !== filter) haptic('selection'); setFilter(next); }}
          />}
          {history.items.length > 0 && activities.length === 0 && <View style={styles.state}>
            <AppText style={styles.stateTitle}>No {filter === 'run' ? 'runs' : 'walks'} to show</AppText>
            <Pressable accessibilityRole="button" onPress={() => setFilter('all')} style={styles.retry}><AppText style={styles.retryText}>Show all activities</AppText></Pressable>
          </View>}
          {history.items.length === 0 && !history.cloudUnavailable && <View style={styles.state}><AppText style={styles.stateTitle}>Your first activity</AppText><AppText style={styles.body}>Save a run or walk to see your weekly progress, pace and route here.</AppText><Pressable accessibilityRole="button" onPress={() => router.push('/run' as Href)} style={styles.retry}><AppText style={styles.retryText}>Start an activity</AppText></Pressable></View>}
        </>}
      </View>}
      renderItem={({ item }) => {
        const pace = item.distanceMeters !== null && item.distanceMeters > 0 && item.activeSeconds > 0
          ? item.activeSeconds * 1000 / item.distanceMeters : null;
        const hour = new Date(item.startedAtMs).getHours();
        const period = hour < 5 ? 'Night' : hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';
        return <ActivityTile
          title={`${period} ${item.mode}`}
          date={dateTime(item.startedAtMs)}
          distance={formatTrackerDistance(item.distanceMeters, units)}
          unit={distanceUnit(units)}
          time={formatTrackerTime(item.activeSeconds * 1000)}
          pace={formatTrackerPace(pace, units)}
          paceUnit={paceUnit(units)}
          note={!item.gps && item.distanceMeters === null ? 'Timer only' : item.completedKmSplits?.some(split => split.gpsCoverage === 'gaps') ? 'Includes GPS gaps' : undefined}
          route={item.gps && <HistoryRoutePreview id={item.id} storage={item.storage} metricVersion={item.metricVersion} enabled={focused && visibleActivities.has(item.id)} />}
          onOpen={() => router.push({ pathname: '/activity/[activityId]', params: { activityId: item.id } } as Href)}
          busy={deleting !== null}
          deleting={deleting === item.id}
          onDelete={() => Alert.alert('Delete this activity?', 'This removes the saved activity and GPS data from your account.', [
            { text: 'Keep', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => { void remove(item.id); } },
          ])}
        />;
      }}
      ListFooterComponent={coach && history.status === 'ready' && history.items.length > 0 ? <View style={styles.coachFooter} onLayout={event => { viewport.current.footerHeight = event.nativeEvent.layout.height; checkFooter(); }}>
      <View pointerEvents="none" style={styles.coach}><CoachRiveAnimation coach={coach} kind="takingNotes" active={focused && footerVisible} /></View>
      <Pressable accessibilityRole="button" onPress={() => router.push('/tracker' as Href)} style={({ pressed }) => [styles.bubble, pressed && styles.pressed]}><View pointerEvents="none" style={styles.bubbleTail} /><AppText style={styles.bubbleText}>Record another activity →</AppText></Pressable>
    </View> : undefined}
    />
  </SafeAreaView>;
}

function LegacyHistoryScreen() {
  const history = useActivityHistory(); const activePlan = useActivePlan(); const units = activePlan.data?.units ?? 'metric';
  if (history.status === 'loading') return <Screen><AppText variant="meta">OPENING RECORDED FACTS…</AppText></Screen>;
  if (history.status === 'unavailable') return <Screen><StateCard actionLabel="Try again" onAction={history.reload} title="History unavailable">Recorded activity facts could not be read from local storage.</StateCard></Screen>;
  return <Screen><PageHeader eyebrow="HISTORY · RECORDED FACTS" title="Training record" description="Completed work stays separate from its original prescription." />{history.logs.length === 0 ? <StateCard title="No activities recorded">History stays empty until a runner saves recorded facts.</StateCard> : history.logs.map((log) => <Fragment key={log.id}><ActivityReceipt log={log} units={units} />{log.sessionId && <Link href={{ pathname: '/log/[sessionId]', params: { sessionId: log.sessionId, corrects: log.id } } as unknown as Href} asChild><Button label="Correct this record" tone="secondary" accessibilityHint="Creates a new version without overwriting this receipt." /></Link>}</Fragment>)}</Screen>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FCFAF6' },
  content: { alignSelf: 'center', width: '100%', maxWidth: 760, flexGrow: 1, gap: 14, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 20 },
  historyHeader: { gap: 14 },
  body: { color: '#655F58', fontSize: 15, lineHeight: 22 },
  note: { color: '#655F58', fontSize: 13, lineHeight: 18 },
  coachFooter: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 'auto', paddingTop: 28, minHeight: 190 }, coach: { height: 156, width: 104 }, bubble: { flex: 1, backgroundColor: '#FFF0DC', borderRadius: 28, padding: 20, marginBottom: 45, minHeight: 70, justifyContent: 'center' }, bubbleText: { color: '#241F1B', fontSize: 16, lineHeight: 23, fontWeight: '600' }, bubbleTail: { position: 'absolute', left: -12, bottom: 18, borderTopWidth: 12, borderBottomWidth: 4, borderRightWidth: 16, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderRightColor: '#FFF0DC' },
  pressed: { opacity: 0.72 },
  state: { backgroundColor: '#FFF0DC', borderRadius: 26, gap: 16, padding: 24 }, stateTitle: { color: '#241F1B', fontSize: 21, fontWeight: '700' }, retry: { backgroundColor: '#B94108', minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }, retryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' }, error: { color: '#AB261C', fontSize: 14 },
});
