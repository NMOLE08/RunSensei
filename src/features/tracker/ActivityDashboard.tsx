import { MotionPressable, Reveal, SegmentIndicator } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import * as React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { Text } from '@/design/Text';

type ActivityMode = 'run' | 'walk';
type DashboardStatus = 'ready' | 'loading' | 'unavailable';

export type ActivityDashboardProps = {
  days: Date[];
  mode: ActivityMode;
  onModeChange: (mode: ActivityMode) => void;
  onStart: () => void;
  starting: boolean;
  startError: string | null;
  status: DashboardStatus;
  onRetry: () => void;
  distance: string;
  unit: string;
  pace: string;
  paceUnit: string;
  runs: number;
  walks: number;
  activeTime: string;
  dailyMeters: number[];
  children?: React.ReactNode;
};

const COLORS = {
  background: '#FCFAF6',
  surface: '#FFFFFF',
  text: '#241F1B',
  secondary: '#70675F',
  accent: '#C94308',
  accentPressed: '#AC3906',
  orange: '#FF7A1A',
  orangeInk: '#BB400C',
  peach: '#FBE4D4',
  stone: '#EFE9E1',
  hairline: '#EAE2D9',
  errorBackground: '#FBEEE8',
  errorText: '#8E2D14',
  errorIconBackground: '#F5D8CA',
  retryBackground: '#F5EFE8',
  retryPressed: '#ECE3D8',
  retryBorder: '#E4DACE',
  stateBadgeBackground: '#FBEAE0',
  white: '#FFFFFF',
} as const;

const TRACK_HEIGHT = 58;

function shortDate(day: Date) {
  return day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const MODE_OPTIONS: readonly { value: ActivityMode; label: string }[] = [
  { value: 'run', label: 'Run' },
  { value: 'walk', label: 'Walk' },
];

function formatDayDistance(meters: number, unit: string): string {
  const trimmedUnit = unit.trim();
  const isMiles = /^mi/i.test(trimmedUnit);
  const divisor = isMiles ? 1609.344 : 1000;
  const label = trimmedUnit || (isMiles ? 'mi' : 'km');
  const converted = meters > 0 ? meters / divisor : 0;

  if (converted <= 0) {
    return `0 ${label}`;
  }

  const decimals = converted >= 100 ? 0 : converted >= 1 ? 1 : 2;
  return `${converted.toFixed(decimals)} ${label}`;
}

export function ActivityDashboard({
  days,
  mode,
  onModeChange,
  onStart,
  starting,
  startError,
  status,
  onRetry,
  distance,
  unit,
  pace,
  paceUnit,
  runs,
  walks,
  activeTime,
  dailyMeters,
  children,
}: ActivityDashboardProps) {
  const { width, fontScale } = useWindowDimensions();

  const stackSummary = width < 350 || fontScale >= 1.15;

  const isRun = mode === 'run';
  const startText = isRun ? 'Start run' : 'Start walk';
  const startA11yLabel = isRun ? 'Start a run' : 'Start a walk';

  const weekMeters = dailyMeters;
  const maxMeters = weekMeters.reduce(
    (largest, value) => Math.max(largest, value),
    0,
  );
  const totalMeters = weekMeters.reduce((sum, value) => sum + value, 0);

  const runCount = runs;
  const walkCount = walks;
  const activityCount = runCount + walkCount;
  const breakdown = `${runCount} ${runCount === 1 ? 'run' : 'runs'} · ${walkCount} ${walkCount === 1 ? 'walk' : 'walks'}`;
  const isEmptyWeek = activityCount === 0 && totalMeters === 0;

  const displayDistance = distance.trim().length > 0 ? distance : '—';
  const displayUnit = unit.trim();
  const displayPace = pace.trim().length > 0 ? pace : '—';
  const displayPaceUnit = paceUnit.trim();
  const displayActiveTime =
    activeTime.trim().length > 0 ? activeTime : '—';

  const distanceA11yLabel = displayUnit
    ? `${displayDistance} ${displayUnit}`
    : displayDistance;
  const paceA11yLabel = displayPaceUnit
    ? `${displayPace} ${displayPaceUnit}`
    : displayPace;

  const errorMessage =
    typeof startError === 'string' ? startError.trim() : '';
  const hasChildren = children !== null && children !== undefined && children !== false;

  const chartLayoutStyle = stackSummary
    ? styles.chartStacked
    : styles.chartInline;
  const summaryLayoutStyle = stackSummary
    ? styles.summaryStacked
    : styles.summaryInline;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.scrollContent}
      contentInsetAdjustmentBehavior="automatic"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.column}>
        <View>
          <View
            style={styles.segmentTrack}
            accessibilityRole="radiogroup"
            accessibilityLabel="Activity type"
          >
            <SegmentIndicator count={MODE_OPTIONS.length} index={mode === 'run' ? 0 : 1} style={styles.segmentSelected} />
            {MODE_OPTIONS.map((option) => {
              const selected = mode === option.value;
              return (
                <MotionPressable
                  key={option.value}
                  disabled={starting}
                  onPress={() => { if (!selected) haptic('selection'); onModeChange(option.value); }}
                  accessibilityRole="radio"
                  accessibilityLabel={option.label}
                  accessibilityState={{
                    checked: selected,
                    disabled: starting,
                  }}
                  style={({ pressed }) => [
                    styles.segment,
                    pressed &&
                      !starting &&
                      (selected
                        ? styles.segmentSelectedPressed
                        : styles.segmentPressed),
                    starting && styles.segmentDisabled,
                  ]}
                >
                  <View
                    style={[
                      styles.segmentDot,
                      selected
                        ? styles.segmentDotSelected
                        : styles.segmentDotHidden,
                    ]}
                  />
                  <Text
                    style={[
                      styles.segmentLabel,
                      selected && styles.segmentLabelSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                </MotionPressable>
              );
            })}
          </View>

          <MotionPressable
            disabled={starting}
            onPress={onStart}
            accessibilityRole="button"
            accessibilityLabel={startA11yLabel}
            accessibilityState={{ disabled: starting, busy: starting }}
            accessibilityHint="Starts GPS tracking for this activity."
            style={({ pressed }) => [
              styles.startButton,
              pressed && !starting && styles.startButtonPressed,
              starting && styles.startButtonBusy,
            ]}
          >
            <View style={styles.startIcon}>
              {starting ? (
                <ActivityIndicator color={COLORS.white} size="small" />
              ) : (
                <View style={styles.playTriangle} />
              )}
            </View>
            <Text style={styles.startButtonText}>{starting ? 'Finding GPS…' : startText}</Text>
          </MotionPressable>

          <Text
            style={[styles.gpsNote, starting && styles.gpsNoteBusy]}
            accessibilityLiveRegion="polite"
          >
            {starting
              ? 'Waiting for GPS. Your timer hasn’t started yet.'
              : 'Your timer starts when GPS is ready.'}
          </Text>

          {errorMessage ? (
            <View
              style={styles.errorBanner}
              accessibilityRole="alert"
              accessibilityLiveRegion="assertive"
              accessibilityLabel={errorMessage}
            >
              <View style={styles.errorIcon}>
                <Text
                  style={styles.errorIconText}
                  allowFontScaling={false}
                >
                  !
                </Text>
              </View>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}
        </View>

        {status === 'loading' ? (
          <View
            style={styles.card}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Loading recent activity"
            accessibilityState={{ busy: true }}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle} accessibilityRole="header">
                Last 7 days
              </Text>
              <ActivityIndicator color={COLORS.accent} size="small" />
            </View>

          </View>
        ) : status === 'unavailable' ? (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle} accessibilityRole="header">
                Last 7 days
              </Text>
            </View>

            <View style={styles.stateBody}>
              <View style={styles.stateBadge}>
                <Text style={styles.stateBadgeText} allowFontScaling={false}>
                  !
                </Text>
              </View>
              <Text style={styles.stateTitle}>
                Weekly activity is unavailable
              </Text>
              <Text style={styles.stateMessage}>
                You can still start a run or walk.
              </Text>
              <MotionPressable
                onPress={onRetry}
                accessibilityRole="button"
                accessibilityLabel="Retry loading recent activity"
                style={({ pressed }) => [
                  styles.retryButton,
                  pressed && styles.retryButtonPressed,
                ]}
              >
                <Text style={styles.retryButtonText}>Retry</Text>
              </MotionPressable>
            </View>
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle} accessibilityRole="header">
                Last 7 days
              </Text>
              <Text style={styles.activityCount}>
                {shortDate(days[0])} – {shortDate(days[6])}
              </Text>
            </View>

            <View style={[styles.summaryRow, summaryLayoutStyle]}>
              <View
                style={[
                  styles.distanceBlock,
                  stackSummary && styles.distanceBlockStacked,
                ]}
                accessible
                accessibilityLabel={`Distance: ${distanceA11yLabel}. ${breakdown}`}
              >
                <View style={styles.distanceRow}>
                  <Text
                    style={styles.distanceValue}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.5}
                    maxFontSizeMultiplier={1.5}
                  >
                    {displayDistance}
                  </Text>
                  <Text style={styles.distanceUnit}>{displayUnit}</Text>
                </View>
                <Text style={styles.activityCount}>{breakdown}</Text>
              </View>

              <View
                style={[styles.chart, chartLayoutStyle]}
                accessibilityLabel="Daily distance over the last 7 days"
              >
                {weekMeters.map((meters, index) => {
                  const day = days[index];
                  const ratio = maxMeters > 0 ? meters / maxMeters : 0;
                  const fillHeight =
                    meters > 0 && maxMeters > 0
                      ? Math.max(4, Math.round(ratio * TRACK_HEIGHT))
                      : 0;

                  return (
                    <View
                      key={index}
                      style={styles.chartColumn}
                      accessible
                      accessibilityLabel={`${day.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}: ${formatDayDistance(
                        meters,
                        unit,
                      )}`}
                    >
                      <View style={styles.barTrack}>
                        {fillHeight > 0 ? (
                          <Reveal variant="bar" delay={index * 22}
                            style={[styles.barFill, { height: fillHeight }]}
                          />
                        ) : null}
                      </View>
                      <Text style={styles.dayLabel}>{day.toLocaleDateString(undefined, { weekday: 'narrow' })}</Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {isEmptyWeek ? (
              <View style={styles.emptyNote}>
                <View style={styles.emptyDot} />
                <Text style={styles.emptyText}>
                  No saved runs or walks in the last 7 days.
                </Text>
              </View>
            ) : null}

            <View style={styles.divider} />

            <View style={styles.statsRow}>
              <View
                style={styles.statColumn}
                accessible
                accessibilityLabel={`Avg pace: ${paceA11yLabel}`}
              >
                <Text style={styles.statLabel}>Avg pace</Text>
                <Text style={styles.statValue} adjustsFontSizeToFit numberOfLines={1}>
                  {displayPace}
                  {displayPaceUnit ? (
                    <Text style={styles.statUnit}> {displayPaceUnit}</Text>
                  ) : null}
                </Text>
              </View>

              <View style={styles.statSeparator} />

              <View
                style={styles.statColumn}
                accessible
                accessibilityLabel={`Activities: ${activityCount}`}
              >
                <Text style={styles.statLabel}>Activities</Text>
                <Text style={styles.statValue} adjustsFontSizeToFit numberOfLines={1}>{activityCount}</Text>
              </View>

              <View style={styles.statSeparator} />

              <View
                style={styles.statColumn}
                accessible
                accessibilityLabel={`Active time: ${displayActiveTime}`}
              >
                <Text style={styles.statLabel}>Active time</Text>
                <Text style={styles.statValue} adjustsFontSizeToFit numberOfLines={1}>{displayActiveTime}</Text>
              </View>
            </View>
          </View>
        )}

        {hasChildren ? <View style={styles.children}>{children}</View> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 40,
    alignItems: 'center',
  },
  column: {
    width: '100%',
    maxWidth: 600,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.stone,
    borderRadius: 999,
    padding: 4,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  segmentSelected: {
    backgroundColor: COLORS.surface,
    shadowColor: '#3D2B1B',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  segmentPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
  },
  segmentSelectedPressed: {
    backgroundColor: '#FAF6F1',
  },
  segmentDisabled: {
    opacity: 0.62,
  },
  segmentDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  segmentDotSelected: {
    backgroundColor: COLORS.orange,
  },
  segmentDotHidden: {
    backgroundColor: 'transparent',
  },
  segmentLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.secondary,
    letterSpacing: 0.1,
    flexShrink: 1,
  },
  segmentLabelSelected: {
    color: COLORS.text,
    fontWeight: '700',
  },
  startButton: {
    marginTop: 12,
    width: '100%',
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 27,
    backgroundColor: COLORS.accent,
    shadowColor: COLORS.accent,
    shadowOpacity: 0.24,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  startButtonPressed: {
    backgroundColor: COLORS.accentPressed,
    shadowOpacity: 0.12,
  },
  startButtonBusy: {
    opacity: 0.9,
  },
  startIcon: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    flexShrink: 0,
  },
  playTriangle: {
    width: 0,
    height: 0,
    marginLeft: 3,
    borderTopWidth: 6,
    borderBottomWidth: 6,
    borderLeftWidth: 10,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: COLORS.white,
  },
  startButtonText: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: 0.2,
    textAlign: 'center',
    flexShrink: 1,
  },
  gpsNote: {
    marginTop: 9,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.secondary,
    textAlign: 'center',
  },
  gpsNoteBusy: {
    color: COLORS.text,
  },
  errorBanner: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: COLORS.errorBackground,
  },
  errorIcon: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.errorIconBackground,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    marginTop: 1,
    flexShrink: 0,
  },
  errorIconText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: COLORS.errorText,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: COLORS.errorText,
  },
  card: {
    marginTop: 22,
    width: '100%',
    padding: 20,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.hairline,
    backgroundColor: COLORS.surface,
    shadowColor: '#2E2014',
    shadowOpacity: 0.045,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.2,
    color: COLORS.text,
    marginRight: 12,
  },
  activityCount: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: COLORS.secondary,
  },
  summaryRow: {
    width: '100%',
  },
  summaryInline: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  distanceBlock: {
    flex: 1,
    minWidth: 0,
  },
  distanceBlockStacked: {
    flex: 0,
    width: '100%',
  },
  distanceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  distanceUnit: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: COLORS.orangeInk,
    marginLeft: 6,
    flexShrink: 0,
  },
  distanceValue: {
    fontSize: 36,
    fontWeight: '700',
    letterSpacing: -1,
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  chartInline: {
    width: 138,
    marginLeft: 14,
    flexShrink: 0,
  },
  chartStacked: {
    width: '100%',
    marginTop: 18,
  },
  chartColumn: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  barTrack: {
    width: 10,
    height: TRACK_HEIGHT,
    borderRadius: 5,
    backgroundColor: COLORS.peach,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 5,
    backgroundColor: COLORS.orange,
  },
  dayLabel: {
    marginTop: 7,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: COLORS.secondary,
    textAlign: 'center',
  },
  emptyNote: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#FAF5EF',
  },
  emptyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.orange,
    marginRight: 9,
    marginTop: 5,
    flexShrink: 0,
  },
  emptyText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: COLORS.secondary,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.hairline,
    marginTop: 18,
    marginBottom: 16,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  statColumn: {
    flex: 1,
    minWidth: 0,
  },
  statSeparator: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    backgroundColor: COLORS.hairline,
    marginHorizontal: 6,
  },
  statLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.15,
    color: COLORS.secondary,
    marginBottom: 5,
  },
  statValue: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '700',
    letterSpacing: -0.2,
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  statUnit: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0,
    color: COLORS.secondary,
  },
  stateBody: {
    alignItems: 'flex-start',
    paddingBottom: 2,
  },
  stateBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.stateBadgeBackground,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  stateBadgeText: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    color: COLORS.accent,
  },
  stateTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  stateMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.secondary,
  },
  retryButton: {
    marginTop: 14,
    minHeight: 44,
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.retryBorder,
    backgroundColor: COLORS.retryBackground,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  retryButtonPressed: {
    backgroundColor: COLORS.retryPressed,
  },
  retryButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  children: {
    marginTop: 16,
    width: '100%',
  },
});
