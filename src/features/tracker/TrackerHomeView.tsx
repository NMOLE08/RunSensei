import { TortoRouteMap } from './TortoRouteMap';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppText } from '@/design/components';
import { colors, glass, spacing } from '@/design/tokens';
import type { UnitSystem } from '@/domain/training/entities';
import { distanceUnit, formatTrackerDistance, formatTrackerPace, formatTrackerTime, paceUnit } from './trackerFormatting';
import { trackerColors as t } from './trackerTheme';

export interface TrackerWeekSummary {
  distanceMeters: number;
  averagePaceSecPerKm: number | null;
  runs: number;
  walks: number;
  activeSeconds: number;
}

export interface TrackerHomeViewProps {
  summary: TrackerWeekSummary;
  summaryStatus: 'loading' | 'ready' | 'unavailable';
  units?: UnitSystem;
  mode: 'run' | 'walk';
  onModeChange: (mode: 'run' | 'walk') => void;
  onStart: () => void;
  starting: boolean;
  startError: string | null;
  onHistory: () => void;
  onRetry: () => void;
  children?: ReactNode;
}

/** Presentation only. All weekly facts come from saved, owner-scoped activities. */
export function TrackerHomeView({ summary, summaryStatus, units = 'metric', mode, onModeChange, onStart, starting, startError, onHistory, onRetry, children }: TrackerHomeViewProps) {
  const { width, height } = useWindowDimensions();
  // Explicit equal dimensions avoid percentage/aspect-ratio distortion in a scroll container.
  const orbitSize = Math.min(252, width - 64, Math.max(208, height * .28));
  const buttonSize = Math.round(orbitSize * .72);
  const ready = summaryStatus === 'ready';
  const totalActivities = summary.runs + summary.walks;
  return <SafeAreaView edges={['left', 'right']} style={styles.safe}>
    <StatusBar style="light" />
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
      <View style={styles.content}>
        <View style={styles.topline}><View style={styles.brand}><View style={styles.brandMark} /><AppText style={styles.brandText}>TORTO</AppText></View><AppText style={styles.topMeta}>OUTDOOR TRACKER</AppText></View>
        <View style={styles.heading}><AppText style={styles.title}>Ready when{`\n`}you are.</AppText><AppText style={styles.subtitle}>A little further. At your own pace.</AppText></View>
        <View style={styles.routeMap}>
          <TortoRouteMap showUserLocation />
        </View>
        <View style={styles.modes} accessibilityRole="radiogroup" accessibilityLabel="Activity type">
          {(['run', 'walk'] as const).map(value => <Pressable key={value} accessibilityRole="radio" accessibilityLabel={value === 'run' ? 'Run' : 'Walk'} accessibilityState={{ selected: mode === value, disabled: starting }} disabled={starting} onPress={() => onModeChange(value)} style={[styles.mode, mode === value && styles.modeSelected]}><AppText style={[styles.modeText, mode === value && styles.modeSelectedText]}>{value === 'run' ? 'Run' : 'Walk'}</AppText></Pressable>)}
        </View>
        <View style={[styles.startArea, { width: orbitSize, height: orbitSize }]}>
          <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.outerOrbit} />
          <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.innerOrbit} />
          <Pressable accessibilityRole="button" accessibilityLabel={starting ? 'Finding GPS signal' : `Start a ${mode}`} accessibilityHint="Starts the selected activity when GPS is ready." accessibilityState={{ disabled: starting, busy: starting }} disabled={starting} onPress={onStart} style={({ pressed }) => [styles.startButton, { width: buttonSize, height: buttonSize }, pressed && styles.startPressed]}>
            <AppText style={styles.startEyebrow}>LET’S GO OUTSIDE</AppText>
            <AppText adjustsFontSizeToFit numberOfLines={1} style={styles.startText}>{starting ? 'GPS…' : 'START'}</AppText>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.play} />
            <AppText style={styles.startCaption}>OUTDOOR {mode.toUpperCase()}</AppText>
          </Pressable>
        </View>
        <AppText accessibilityLiveRegion="polite" style={styles.gpsNote}>{starting ? 'Finding a reliable GPS signal. Your timer has not started yet.' : 'Your timer starts when GPS is ready.'}</AppText>
        {startError && <View accessibilityRole="alert" style={styles.notice}><AppText style={styles.noticeText}>{startError}</AppText></View>}
        <View style={styles.weekHeader}><AppText style={styles.sectionLabel}>THIS WEEK</AppText><AppText style={styles.weekCount}>{ready ? `${totalActivities} ${totalActivities === 1 ? 'activity' : 'activities'}` : 'Saved activities'}</AppText></View>
        <View style={styles.metricRow}>
          <Metric value={ready ? formatTrackerDistance(summary.distanceMeters, units) : '—'} label={`WEEKLY ${distanceUnit(units).toUpperCase()}`} />
          <Metric value={ready ? formatTrackerPace(summary.averagePaceSecPerKm, units) : '—'} label="AVG PACE" detail={paceUnit(units)} />
          <Metric value={ready ? String(summary.runs) : '—'} label="RUNS" accent />
        </View>
        {summaryStatus === 'loading' ? <AppText accessibilityLiveRegion="polite" style={styles.note}>Loading your saved week…</AppText> : summaryStatus === 'unavailable' ? <View accessibilityRole="alert" style={styles.notice}><AppText style={styles.noticeText}>Your saved week could not be read. You can still open the tracker.</AppText><Pressable accessibilityRole="button" accessibilityLabel="Try loading saved activities again" onPress={onRetry} style={styles.retry}><AppText style={styles.retryText}>Try again</AppText></Pressable></View> : <AppText style={styles.note}>{totalActivities === 0 ? 'Your week starts with your first saved activity.' : `${summary.walks} ${summary.walks === 1 ? 'walk' : 'walks'} · ${formatTrackerTime(summary.activeSeconds * 1000)} active time · Saved on this phone`}</AppText>}
        <Pressable accessibilityRole="button" accessibilityLabel="View your activities" accessibilityHint="Opens your saved activity history." onPress={onHistory} style={({ pressed }) => [styles.historyButton, pressed && styles.pressed]}><View><AppText style={styles.historyTitle}>Your activities</AppText><AppText style={styles.historyCopy}>Every run, every step forward.</AppText></View><AppText style={styles.historyArrow}>↗</AppText></Pressable>
        {children}
      </View>
    </ScrollView>
  </SafeAreaView>;
}

function Metric({ value, label, detail, accent = false }: { value: string; label: string; detail?: string; accent?: boolean }) {
  return <View style={styles.metric}><View style={[styles.metricMark, accent && styles.metricMarkAccent]} /><AppText adjustsFontSizeToFit numberOfLines={1} style={[styles.metricValue, accent && styles.accentText]}>{value}</AppText><AppText style={styles.metricLabel}>{label}</AppText>{detail && <AppText style={styles.metricDetail}>{detail}</AppText>}</View>;
}

const styles = StyleSheet.create({
  routeMap: { height: 220, borderRadius: 22, overflow: 'hidden' },
  safe: { backgroundColor: t.background, backgroundImage: glass.gradient, flex: 1 }, scroll: { flexGrow: 1 }, content: { alignSelf: 'center', width: '100%', maxWidth: 650, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xl, gap: spacing.sm },
  topline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }, brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs }, brandMark: { width: 9, height: 9, borderRadius: 3, backgroundColor: t.accent }, brandText: { color: t.text, fontSize: 13, fontWeight: '800', letterSpacing: 3 }, topMeta: { color: t.muted, fontSize: 9, fontWeight: '600', letterSpacing: 1.4, flexShrink: 1 },
  heading: { gap: 6, paddingTop: spacing.xs }, title: { color: t.text, fontSize: 38, lineHeight: 41, letterSpacing: -1.8, fontWeight: '800' }, subtitle: { color: t.muted, fontSize: 14, lineHeight: 21 },
  modes: { flexDirection: 'row', justifyContent: 'center', gap: 10, paddingTop: spacing.xs }, mode: { minWidth: 112, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, borderWidth: 1, borderColor: glass.edge, backgroundColor: glass.surface, backgroundImage: glass.sheen }, modeSelected: { backgroundColor: t.accent, borderColor: t.accent }, modeText: { color: t.muted, fontSize: 15, fontWeight: '700' }, modeSelectedText: { color: t.background },
  startArea: { flexShrink: 0, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginTop: 2 }, outerOrbit: { position: 'absolute', inset: 1, borderRadius: 999, borderWidth: 1, borderColor: t.border }, innerOrbit: { position: 'absolute', inset: 15, borderRadius: 999, borderWidth: 4, borderColor: t.accent },
  startButton: { flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: glass.edge, backgroundColor: glass.surface, backgroundImage: glass.sheen, paddingHorizontal: 18, gap: 7 }, startPressed: { backgroundColor: t.surfaceRaised, borderColor: t.accent }, startEyebrow: { color: t.muted, fontSize: 9, fontWeight: '600', letterSpacing: 1.1, textAlign: 'center' }, startText: { color: t.text, fontSize: 43, lineHeight: 50, fontWeight: '800', letterSpacing: -1.8 }, play: { width: 0, height: 0, borderTopWidth: 8, borderBottomWidth: 8, borderLeftWidth: 12, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: t.accent, marginLeft: 4 }, startCaption: { color: t.muted, fontSize: 9, fontWeight: '700', letterSpacing: 1.5, marginTop: 4, textAlign: 'center' }, gpsNote: { textAlign: 'center', color: t.muted, fontSize: 12, lineHeight: 18 },
  weekHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: spacing.xs }, sectionLabel: { color: t.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1.8 }, weekCount: { color: t.muted, fontSize: 12, flexShrink: 1 }, metricRow: { flexDirection: 'row', gap: 10 }, metric: { flex: 1, minWidth: 0, backgroundColor: t.surface, borderRadius: 19, padding: 13, gap: 5 }, metricMark: { width: 16, height: 3, backgroundColor: colors.moss, borderRadius: 2, marginBottom: 8 }, metricMarkAccent: { backgroundColor: t.accent }, metricValue: { color: t.text, fontSize: 29, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'], lineHeight: 35 }, accentText: { color: t.accent }, metricLabel: { color: t.muted, fontSize: 9, fontWeight: '700', letterSpacing: .9 }, metricDetail: { color: t.muted, fontSize: 10 }, note: { color: t.muted, fontSize: 11, lineHeight: 17 },
  historyButton: { backgroundColor: t.surface, borderRadius: 20, minHeight: 76, padding: spacing.md, gap: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }, historyTitle: { color: t.text, fontSize: 16, fontWeight: '700' }, historyCopy: { color: t.muted, fontSize: 12, marginTop: 3 }, historyArrow: { color: t.accent, fontSize: 27 }, pressed: { opacity: .72 }, notice: { padding: spacing.md, backgroundColor: t.surfaceRaised, borderRadius: 14, gap: 5 }, noticeText: { color: t.muted, fontSize: 13, lineHeight: 20 }, retry: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 4 }, retryText: { color: t.accentSoft, fontSize: 14, fontWeight: '700' },
});
