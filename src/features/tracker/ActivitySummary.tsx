import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { openTrackerHistory } from '@/application/trackerHistory';
import { getTrackerOwnerId } from '@/application/trackerIdentity';
import { first5kMilestone } from '@/domain/coachMilestones';
import { useFocusEffect } from 'expo-router';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { TrackerHistoryItem } from '@/application/trackerHistory';
import { AppText } from '@/design/components';
import { colors, spacing } from '@/design/tokens';
import type { UnitSystem } from '@/domain/training/entities';
import { distanceUnit, formatTrackerDistance, formatTrackerPace, formatTrackerTime, paceUnit } from './trackerFormatting';
import { trackerColors as t } from './trackerTheme';

/** A presentation of a saved snapshot. It never recalculates the recorded distance. */
export function ActivitySummary({ activity, units = 'metric' }: { activity: TrackerHistoryItem; units?: UnitSystem }) {
  const { user } = useAuth();
  const coach = useSelectedCoach();
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const [milestone, setMilestone] = useState<{ owner: string; activity: string; id: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (user) void (async () => {
      if (await getTrackerOwnerId() !== user.id) return;
      const history = await openTrackerHistory(true);
      if (await getTrackerOwnerId() !== user.id) return;
      const id = first5kMilestone(activity.id, history);
      if (!cancelled && id) setMilestone({ owner: user.id, activity: activity.id, id });
    })().catch(() => undefined);
    return () => { cancelled = true; };
  }, [activity.id, user]);
  const showMilestone = milestone?.owner === user?.id && milestone?.activity === activity.id;
  const summaryMotion = showMilestone ? 'milestone' : 'takingNotes';
  const { fontScale } = useWindowDimensions();
  const columnSize = { width: 44 * Math.min(fontScale, 2) };
  const pace = activity.distanceMeters !== null && activity.distanceMeters > 0 && activity.activeSeconds > 0
    ? activity.activeSeconds * 1000 / activity.distanceMeters : null;
  const splits = activity.completedKmSplits;
  const validPaces = splits?.filter(split => Number.isFinite(split.paceSecPerKm) && split.paceSecPerKm > 0).map(split => split.paceSecPerKm) ?? [];
  const fastest = validPaces.length ? Math.min(...validPaces) : null;
  const hasGaps = splits?.some(split => split.gpsCoverage === 'gaps') ?? false;
  const pausedSeconds = Math.max(0, activity.elapsedSeconds - activity.activeSeconds);
  return <View style={styles.summary}>
    <View style={styles.heading}>
      <AppText style={styles.eyebrow}>{activity.mode === 'run' ? 'RUN SUMMARY' : 'WALK SUMMARY'}</AppText>
      <AppText style={styles.date}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(activity.startedAtMs))}</AppText>
    </View>
    {showMilestone && <AppText style={styles.achievement}>FIRST 5K COMPLETE</AppText>}
    {coach && <View pointerEvents="none" style={styles.coach}><CoachRiveAnimation key={`${activity.id}:${coach}:${summaryMotion}`} coach={coach} kind={summaryMotion} playOnce active={focused} /></View>}
    <View style={styles.hero} accessibilityLabel={activity.distanceMeters === null || !Number.isFinite(activity.distanceMeters) || activity.distanceMeters < 0 ? 'Distance unavailable' : `Distance ${formatTrackerDistance(activity.distanceMeters, units)} ${distanceUnit(units)}`}>
      <AppText adjustsFontSizeToFit numberOfLines={1} style={styles.distance}>{formatTrackerDistance(activity.distanceMeters, units)}</AppText>
      <AppText style={styles.distanceLabel}>{activity.distanceMeters === null ? 'DISTANCE UNAVAILABLE' : `${distanceUnit(units).toUpperCase()} COMPLETED`}</AppText>
    </View>
    <View style={styles.metricRow}>
      <SummaryMetric label="Active time" value={formatTrackerTime(activity.activeSeconds * 1000)} />
      <SummaryMetric label="Average pace" value={formatTrackerPace(pace, units)} detail={paceUnit(units)} accent />
    </View>
    <View style={styles.clockRow}>
      <View style={styles.clock}><AppText style={styles.metricLabel}>Elapsed</AppText><AppText numberOfLines={1} adjustsFontSizeToFit style={styles.clockValue}>{formatTrackerTime(activity.elapsedSeconds * 1000)}</AppText></View>
      <View style={styles.clock}><AppText style={styles.metricLabel}>Paused / interruptions</AppText><AppText numberOfLines={1} adjustsFontSizeToFit style={styles.clockValue}>{formatTrackerTime(pausedSeconds * 1000)}</AppText></View>
    </View>
    <View style={styles.splitPanel}>
      <View style={styles.panelHeading}><AppText style={styles.sectionTitle}>Split comparison</AppText><AppText style={styles.eyebrow}>1 KM SPLITS</AppText></View>
      {!activity.gps ? <AppText style={styles.body}>Distance splits are unavailable for a timer-only activity.</AppText>
        : splits === null ? <AppText style={styles.body}>Splits were not stored for this older recording.</AppText>
          : splits.length === 0 ? <AppText style={styles.body}>Splits appear after your first full kilometre.</AppText>
            : <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chart} accessibilityLabel="Completed kilometre split comparison. Faster splits are taller.">
                {splits.map(split => {
                  const valid = Number.isFinite(split.paceSecPerKm) && split.paceSecPerKm > 0;
                  const height = valid && fastest !== null ? 100 * fastest / split.paceSecPerKm : 0;
                  return <View key={split.id} style={[styles.barColumn, columnSize]} accessibilityLabel={`Kilometre ${split.kilometre}, ${formatTrackerPace(split.paceSecPerKm, units)} ${paceUnit(units)}${split.gpsCoverage === 'gaps' ? ', includes a GPS gap' : ''}`}>
                    <AppText style={styles.barValue}>{formatTrackerPace(split.paceSecPerKm, units)}</AppText>
                    <View style={styles.barTrack}>{valid && <View style={[styles.bar, { height: `${height}%`, backgroundColor: split.gpsCoverage === 'gaps' ? colors.butter : split.paceSecPerKm === fastest ? t.accent : colors.moss }]} />}</View>
                    <AppText style={styles.barLabel}>{split.kilometre}</AppText>
                  </View>;
                })}
              </ScrollView>
              <View style={styles.tableHeader}><AppText style={styles.tableLabel}>SPLIT</AppText><AppText style={styles.tableLabel}>TIME</AppText><AppText style={styles.tableLabel}>{paceUnit(units).toUpperCase()}</AppText></View>
              {splits.map(split => <View key={split.id} style={styles.tableRow}>
                <AppText style={styles.splitNumber}>KM {split.kilometre}{split.gpsCoverage === 'gaps' ? ' · gap' : ''}</AppText>
                <AppText style={styles.tableValue}>{formatTrackerTime(split.durationMs)}</AppText>
                <AppText style={[styles.tableValue, split.paceSecPerKm === fastest && styles.bestPace]}>{formatTrackerPace(split.paceSecPerKm, units)}</AppText>
              </View>)}
            </>}
    </View>
    {hasGaps && <View accessibilityRole="alert" style={styles.warning}><AppText style={styles.warningTitle}>Some splits include GPS gaps</AppText><AppText style={styles.body}>Missing observations can limit distance and pace accuracy. The recorded result has not been filled in or estimated.</AppText></View>}
    {activity.researchFeedback && <View style={styles.splitPanel}>
      <AppText style={styles.sectionTitle}>Workout feedback</AppText>
      <AppText style={styles.body}>Planned {activity.researchFeedback.plannedDate} · {activity.researchFeedback.status.replaceAll('_', ' ')}</AppText>
      <AppText style={styles.body}>Difficulty: {activity.researchFeedback.difficulty?.replaceAll('_', ' ') ?? 'Not reported'} · RPE: {activity.researchFeedback.rpe ?? 'Not reported'}</AppText>
      <AppText style={styles.body}>Fatigue: {activity.researchFeedback.fatigue?.replaceAll('_', ' ') ?? 'Not reported'} · Discomfort: {activity.researchFeedback.discomfort?.replaceAll('_', ' ') ?? 'Not reported'}</AppText>
      {activity.researchFeedback.note && <AppText style={styles.body}>{activity.researchFeedback.note}</AppText>}
    </View>}
  </View>;
}

function SummaryMetric({ label, value, detail, accent = false }: { label: string; value: string; detail?: string; accent?: boolean }) {
  return <View style={[styles.metric, accent && styles.metricAccent]}><AppText style={styles.metricLabel}>{label}</AppText><AppText adjustsFontSizeToFit numberOfLines={1} style={styles.metricValue}>{value}</AppText>{detail && <AppText style={styles.note}>{detail}</AppText>}</View>;
}

const styles = StyleSheet.create({
  coach: { alignSelf: 'center', height: 144, width: 144 }, achievement: { color: colors.butter, textAlign: 'center', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  summary: { gap: spacing.md }, heading: { alignItems: 'center', gap: spacing.xs, paddingTop: spacing.sm }, eyebrow: { color: t.muted, fontSize: 10, fontWeight: '700', letterSpacing: 2 }, date: { color: t.muted, fontSize: 13 },
  hero: { alignItems: 'center', paddingBottom: spacing.md, gap: spacing.xs }, distance: { color: t.text, fontSize: 92, lineHeight: 102, fontWeight: '800', letterSpacing: -5, fontVariant: ['tabular-nums'], maxWidth: '100%' }, distanceLabel: { color: t.accent, fontSize: 12, fontWeight: '800', letterSpacing: 2 },
  metricRow: { flexDirection: 'row', gap: spacing.sm }, metric: { backgroundColor: t.surface, borderRadius: 24, padding: spacing.md, gap: spacing.xs, flex: 1, minWidth: 0 }, metricAccent: { borderLeftColor: t.accent, borderLeftWidth: 3 }, metricLabel: { color: t.muted, fontSize: 12 }, metricValue: { color: t.text, fontSize: 31, lineHeight: 38, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  clockRow: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.xs, paddingVertical: spacing.xs }, clock: { flex: 1, minWidth: 0, gap: 3 }, clockValue: { color: t.text, fontSize: 18, fontVariant: ['tabular-nums'], fontWeight: '600' },
  splitPanel: { backgroundColor: t.surface, borderRadius: 28, padding: spacing.lg, gap: spacing.md }, panelHeading: { alignItems: 'flex-start', gap: 5 }, sectionTitle: { color: t.text, fontSize: 18, fontWeight: '700' }, chart: { alignItems: 'flex-start', justifyContent: 'center', gap: 6, paddingTop: spacing.xs, paddingBottom: spacing.xs, flexGrow: 1 }, barColumn: { alignItems: 'center', gap: 6 }, barValue: { color: t.text, fontSize: 10, fontWeight: '600', fontVariant: ['tabular-nums'] }, barTrack: { height: 114, width: 30, backgroundColor: t.surfaceRaised, borderRadius: 16, justifyContent: 'flex-end', overflow: 'hidden' }, bar: { width: '100%', borderRadius: 16 }, barLabel: { color: t.muted, fontSize: 11 },
  tableHeader: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: t.border, flexDirection: 'row', paddingBottom: spacing.sm, gap: spacing.sm }, tableLabel: { color: t.muted, fontSize: 10, flex: 1, letterSpacing: 1 }, tableRow: { flexDirection: 'row', gap: spacing.sm, paddingVertical: 7 }, splitNumber: { color: t.muted, fontSize: 12, flex: 1 }, tableValue: { color: t.text, fontSize: 13, flex: 1, fontVariant: ['tabular-nums'] }, bestPace: { color: t.accent },
  body: { color: t.muted, fontSize: 13, lineHeight: 20 }, note: { color: t.muted, fontSize: 11, lineHeight: 17 }, warning: { backgroundColor: t.surface, borderLeftColor: t.warning, borderLeftWidth: 3, borderRadius: 16, padding: spacing.md, gap: 5 }, warningTitle: { color: t.warning, fontSize: 14, fontWeight: '700' },
});
