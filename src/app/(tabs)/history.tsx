import { Link, router, type Href } from 'expo-router';
import { Fragment, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, spacing } from '@/design/tokens';
import { trackerColors as t } from '@/features/tracker/trackerTheme';
import { distanceUnit, formatTrackerDistance, formatTrackerPace, formatTrackerTime, paceUnit } from '@/features/tracker/trackerFormatting';
import { useTrackerUnits } from '@/features/tracker/useTrackerUnits';
import { AppText, Button, PageHeader, Screen } from '@/design/components';
import { ActivityReceipt, StateCard } from '@/features/execution/components';
import { useActivePlan } from '@/features/execution/useActivePlan';
import { useActivityHistory } from '@/features/history/useActivityHistory';
import { trackerOnly } from '@/config/productMode';
import { useTrackerHistory } from '@/features/tracker/useTrackerHistory';
import { PendingResearchCheckinCard } from '@/features/tracker/PendingResearchCheckinCard';

function dateTime(timestamp: number) { return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp)); }

export default function HistoryScreen() { return trackerOnly ? <TrackerHistoryScreen /> : <LegacyHistoryScreen />; }

function TrackerHistoryScreen() {
  const history = useTrackerHistory();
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
  return <SafeAreaView edges={['left', 'right']} style={styles.safe}><StatusBar style="light" /><ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <View style={styles.heading}><AppText style={styles.eyebrow}>YOUR RECORD</AppText><AppText style={styles.title}>Saved activities</AppText><AppText style={styles.body}>Every run. Every walk. Your progress.</AppText></View>
    {unitsStatus === 'unavailable' && <AppText style={styles.note}>Unit preference could not be read. Distances currently use {distanceUnit(units)}.</AppText>}
    {deleteError && <AppText accessibilityRole="alert" style={styles.error}>{deleteError}</AppText>}
    {history.cloudUnavailable && <View style={styles.state}><AppText style={styles.stateTitle}>Older activities need internet</AppText><AppText style={styles.body}>Recent activities are still available on this phone. Connect to load older runs and walks.</AppText><Pressable accessibilityRole="button" onPress={history.reload} style={styles.retry}><AppText style={styles.retryText}>Try again</AppText></Pressable></View>}
    {history.status === 'loading' ? <View style={styles.state}><AppText accessibilityLiveRegion="polite" style={styles.body}>Opening saved activities…</AppText></View>
      : history.status === 'unavailable' ? <View style={styles.state}><AppText style={styles.stateTitle}>History unavailable</AppText><AppText style={styles.body}>Saved activities could not be loaded.</AppText><Pressable accessibilityRole="button" onPress={history.reload} style={styles.retry}><AppText style={styles.retryText}>Try again</AppText></Pressable></View>
        : <>
          {history.pendingCheckins.map(item => <PendingResearchCheckinCard key={`${item.activityId}:${item.assignmentId}`} checkin={item} />)}
          {history.items.length === 0 ? history.cloudUnavailable ? null : <View style={styles.state}><AppText style={styles.stateTitle}>Your first finish starts here.</AppText><AppText style={styles.body}>Save a run or walk to see your distance, pace and kilometre splits here.</AppText><Pressable accessibilityRole="button" onPress={() => router.push('/run' as Href)} style={styles.retry}><AppText style={styles.retryText}>Start an activity</AppText></Pressable></View>
            : history.items.map(item => {
              const pace = item.distanceMeters !== null && item.distanceMeters > 0 && item.activeSeconds > 0 ? item.activeSeconds * 1000 / item.distanceMeters : null;
              const splitCount = item.completedKmSplits?.length;
              return <View key={item.id} style={styles.activity}>
                <Link href={{ pathname: '/activity/[activityId]', params: { activityId: item.id } } as unknown as Href} asChild><Pressable accessibilityRole="button" accessibilityLabel={`View ${item.mode} from ${dateTime(item.startedAtMs)}`} accessibilityHint="Opens saved time, pace and all recorded kilometre splits." style={({ pressed }) => [styles.activityBody, pressed && styles.pressed]}>
                  <View style={styles.cardHeading}><AppText style={styles.mode}>{item.mode.toUpperCase()}</AppText><AppText style={styles.date}>{dateTime(item.startedAtMs)}</AppText><AppText style={styles.arrow}>↗</AppText></View>
                  <View style={styles.distanceRow}><AppText numberOfLines={1} adjustsFontSizeToFit style={styles.distance}>{formatTrackerDistance(item.distanceMeters, units)}</AppText><AppText style={styles.unit}>{distanceUnit(units)}</AppText></View>
                  <View style={styles.metrics}><View style={styles.metric}><AppText numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>{formatTrackerTime(item.activeSeconds * 1000)}</AppText><AppText style={styles.note}>Active time</AppText></View><View style={styles.metric}><AppText numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>{formatTrackerPace(pace, units)}</AppText><AppText style={styles.note}>{paceUnit(units)} average</AppText></View><View style={styles.metric}><AppText numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>{formatTrackerTime(item.elapsedSeconds * 1000)}</AppText><AppText style={styles.note}>Elapsed</AppText></View></View>
                  <AppText style={styles.note}>{!item.gps ? 'Timer-only activity' : splitCount === undefined ? 'Older recording · splits unavailable' : `${splitCount} completed kilometre split${splitCount === 1 ? '' : 's'}`}{item.completedKmSplits?.some(split => split.gpsCoverage === 'gaps') ? ' · GPS gaps' : ''}{item.researchFeedback ? ' · Workout feedback saved' : ''}</AppText>
                </Pressable></Link>
                <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.mode} from ${dateTime(item.startedAtMs)}`} accessibilityState={{ disabled: deleting !== null }} disabled={deleting !== null} onPress={() => Alert.alert('Delete this activity?', 'This removes the saved activity and GPS data from your account.', [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void remove(item.id); } }])} style={({ pressed }) => [styles.delete, pressed && styles.pressed]}><AppText style={styles.deleteText}>{deleting === item.id ? 'Deleting…' : 'Delete activity'}</AppText></Pressable>
              </View>;
            })}
        </>}
  </ScrollView></SafeAreaView>;
}

function LegacyHistoryScreen() {
  const history = useActivityHistory(); const activePlan = useActivePlan(); const units = activePlan.data?.units ?? 'metric';
  if (history.status === 'loading') return <Screen><AppText variant="meta">OPENING RECORDED FACTS…</AppText></Screen>;
  if (history.status === 'unavailable') return <Screen><StateCard actionLabel="Try again" onAction={history.reload} title="History unavailable">Recorded activity facts could not be read from local storage.</StateCard></Screen>;
  return <Screen><PageHeader eyebrow="HISTORY · RECORDED FACTS" title="Training record" description="Completed work stays separate from its original prescription." />{history.logs.length === 0 ? <StateCard title="No activities recorded">History stays empty until a runner saves recorded facts.</StateCard> : history.logs.map((log) => <Fragment key={log.id}><ActivityReceipt log={log} units={units} />{log.sessionId && <Link href={{ pathname: '/log/[sessionId]', params: { sessionId: log.sessionId, corrects: log.id } } as unknown as Href} asChild><Button label="Correct this record" tone="secondary" accessibilityHint="Creates a new version without overwriting this receipt." /></Link>}</Fragment>)}</Screen>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: t.background }, content: { alignSelf: 'center', width: '100%', maxWidth: 760, gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.xxl },
  heading: { gap: spacing.xs, paddingTop: spacing.sm, paddingBottom: spacing.md }, eyebrow: { color: t.accent, fontSize: 10, fontWeight: '800', letterSpacing: 2 }, title: { color: t.text, fontSize: 34, fontWeight: '800', letterSpacing: -1 }, body: { color: t.muted, fontSize: 14, lineHeight: 21 }, note: { color: t.muted, fontSize: 11, lineHeight: 17 },
  activity: { backgroundColor: t.surface, borderRadius: 26, overflow: 'hidden' }, activityBody: { gap: spacing.md, padding: spacing.lg }, cardHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs }, mode: { color: t.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.6 }, date: { color: t.muted, fontSize: 11, flex: 1, textAlign: 'right' }, arrow: { color: t.text, fontSize: 22 }, distanceRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs }, distance: { flexShrink: 1, minWidth: 0, color: t.text, fontSize: 51, lineHeight: 59, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -2 }, unit: { color: t.muted, fontSize: 18 }, metrics: { flexDirection: 'row', gap: spacing.sm }, metric: { flex: 1, minWidth: 0, gap: 4 }, metricValue: { color: t.text, fontSize: 19, fontWeight: '700', fontVariant: ['tabular-nums'] },
  delete: { minHeight: 48, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border, justifyContent: 'center' }, deleteText: { color: t.danger, fontSize: 12, fontWeight: '600' }, pressed: { opacity: 0.72 },
  state: { backgroundColor: t.surface, borderRadius: 26, gap: spacing.md, padding: spacing.lg }, stateTitle: { color: t.text, fontSize: 21, fontWeight: '700' }, retry: { backgroundColor: t.accent, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md }, retryText: { color: colors.onAccent, fontSize: 14, fontWeight: '800' }, error: { color: t.danger, fontSize: 14 },
});
