import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/design/components';
import { useTrackerHistory } from '@/features/tracker/useTrackerHistory';
import { usePlanAvailability } from '@/features/execution/usePlanAvailability';
import { PendingResearchCheckinCard } from '@/features/tracker/PendingResearchCheckinCard';
import { consumerStatusForPlanAvailability, presentPlanAvailability } from '@/features/execution/planAvailabilityPresentation';
import { TrackerHomeView } from './TrackerHomeView';
import { useTrackerUnits } from './useTrackerUnits';
import { trackerColors as t } from './trackerTheme';

function localDate(value: Date) { return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`; }
function weekStartDate(value: Date) { const start = new Date(value.getFullYear(), value.getMonth(), value.getDate()); const day = (start.getDay() + 6) % 7; start.setDate(start.getDate() - day); return start; }

export function TrackerHome() {
  const history = useTrackerHistory();
  const planAvailability = usePlanAvailability();
  const { units, status: unitStatus } = useTrackerUnits();
  const today = new Date();
  const startDate = localDate(weekStartDate(today));
  const endDate = localDate(today);
  const thisWeek = history.items.filter(item => { const date = localDate(new Date(item.startedAtMs)); return date >= startDate && date <= endDate; });
  const gpsItems = thisWeek.filter(item => item.gps && item.distanceMeters !== null && Number.isFinite(item.distanceMeters) && item.distanceMeters >= 0);
  const gpsDistance = gpsItems.reduce((total, item) => total + (item.distanceMeters ?? 0), 0);
  const gpsActiveSeconds = gpsItems.reduce((total, item) => total + item.activeSeconds, 0);

  return <TrackerHomeView
    summary={{ distanceMeters: gpsDistance, averagePaceSecPerKm: gpsDistance > 0 && gpsActiveSeconds > 0 ? gpsActiveSeconds * 1000 / gpsDistance : null, runs: thisWeek.filter(item => item.mode === 'run').length, walks: thisWeek.filter(item => item.mode === 'walk').length, activeSeconds: thisWeek.reduce((total, item) => total + item.activeSeconds, 0) }}
    summaryStatus={history.status}
    units={units}
    onStartRun={() => router.push('/run?mode=run' as Href)}
    onStartWalk={() => router.push('/run?mode=walk' as Href)}
    onHistory={() => router.push('/history' as Href)}
    onRetry={history.reload}
  >
    {unitStatus === 'unavailable' && <AppText style={styles.copy}>Unit preference could not be refreshed. Showing the current units.</AppText>}
    {history.status === 'ready' && history.pendingCheckins.map(item => <PendingResearchCheckinCard key={`${item.activityId}:${item.assignmentId}`} checkin={item} />)}
    {planAvailability.status === 'ready' && planAvailability.data && planAvailability.data.state !== 'active_approved' && <PlanNextStep availability={planAvailability.data} />}
    {planAvailability.status === 'unavailable' && <View style={styles.plan}><AppText style={styles.eyebrow}>TRAINING PLAN</AppText><AppText style={styles.copy}>Plan status could not be checked. Your GPS tracker is still available.</AppText><Action label="Try plan status again" onPress={() => { void planAvailability.reload(); }} /></View>}
  </TrackerHomeView>;
}

function PlanNextStep({ availability }: { availability: NonNullable<ReturnType<typeof usePlanAvailability>['data']> }) {
  const status = consumerStatusForPlanAvailability(availability);
  const recovery = presentPlanAvailability(availability);
  return <View style={styles.plan}><AppText style={styles.eyebrow}>YOUR TRAINING</AppText><AppText style={styles.planTitle}>{status.title}</AppText><AppText style={styles.copy}>{status.message}</AppText><Action label={recovery.actionLabel ?? 'View plan'} onPress={() => router.push((recovery.actionPath ?? '/plan') as Href)} /></View>;
}

function Action({ label, onPress }: { label: string; onPress: () => void }) { return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.pressed]}><AppText style={styles.actionText}>{label} ↗</AppText></Pressable>; }

const styles = StyleSheet.create({ plan: { padding: 18, borderRadius: 20, gap: 8, backgroundColor: t.surface }, eyebrow: { color: t.muted, fontSize: 10, letterSpacing: 1.4, fontWeight: '700' }, planTitle: { color: t.text, fontSize: 20, fontWeight: '700' }, copy: { color: t.muted, fontSize: 13, lineHeight: 20 }, action: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 3 }, actionText: { color: t.accentSoft, fontSize: 14, fontWeight: '700' }, pressed: { opacity: .72 } });
