import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import type { DateOnly } from '@/domain/calendar/dateOnly';
import type { SessionAssignment, SessionResolution } from '@/domain/training/entities';
import { AppText } from '@/design/components';
import { journey, spacing } from '@/design/tokens';
import { weekStopForDate, type PublishedWeekStop } from './trainingJourney';

const STOP_CELL_WIDTH = 92;
const ROUTE_HEIGHT = 96;
const ROUTE_LINE_CENTER = 45;
const STOP_OFFSETS = [0, -4, 2, -3, 3, -1] as const;

export interface TrainingJourneyOverviewProps {
  stops: readonly PublishedWeekStop[];
  selectedDate: DateOnly;
  today: DateOnly;
  resolutions: readonly SessionResolution[];
  onSelectWeek: (weekStart: DateOnly) => void;
}

export function TrainingJourneyOverview({
  stops,
  selectedDate,
  today,
  resolutions,
  onSelectWeek,
}: TrainingJourneyOverviewProps) {
  const selectedStop = weekStopForDate(stops, selectedDate);
  const currentStop = weekStopForDate(stops, today);
  const focusWeekStart = selectedStop?.weekStart ?? currentStop?.weekStart ?? stops[0]?.weekStart ?? null;
  const selectedCompleted = selectedStop ? completedCount(selectedStop.assignments, resolutions) : 0;

  const scrollRef = useRef<ScrollViewInstance>(null);
  const stopLayouts = useRef(new Map<string, { x: number; width: number }>());
  const [viewportWidth, setViewportWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (mounted) setReduceMotion(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!focusWeekStart || viewportWidth <= 0) return;
    const layout = stopLayouts.current.get(focusWeekStart);
    if (!layout) return;
    const maximumOffset = Math.max(0, contentWidth - viewportWidth);
    const target = Math.max(0, Math.min(maximumOffset, layout.x + layout.width / 2 - viewportWidth / 2));
    scrollRef.current?.scrollTo({ x: target, animated: !reduceMotion });
  }, [contentWidth, focusWeekStart, layoutVersion, reduceMotion, viewportWidth]);

  return <View style={styles.card}>
    <View style={styles.header}>
      <View style={styles.headerCopy}>
        <AppText variant="meta" style={styles.eyebrow}>PUBLISHED WEEKS</AppText>
        <AppText variant="section" style={styles.title}>
          {selectedStop ? formatWeekRange(selectedStop.weekStart, selectedStop.weekEnd) : stops.length > 0 ? 'Selected week not published' : 'No published weeks yet'}
        </AppText>
        <AppText accessibilityLiveRegion="polite" style={styles.detail}>
          {selectedStop
            ? `${selectedStop.assignments.length} workout${selectedStop.assignments.length === 1 ? '' : 's'} saved · ${selectedCompleted} completed`
            : stops.length > 0
              ? `No saved workout falls in the week of ${formatDate(selectedDate, { month: 'long', day: 'numeric' })}.`
              : 'Saved training weeks will appear here.'}
        </AppText>
      </View>
      {selectedStop && <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.countBubble}>
        <AppText variant="title" style={styles.countValue}>{selectedCompleted}/{selectedStop.assignments.length}</AppText>
        <AppText variant="meta" style={styles.countLabel}>DONE</AppText>
      </View>}
    </View>

    {stops.length > 0 && <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      onContentSizeChange={(width) => setContentWidth(width)}
      onLayout={(event) => setViewportWidth(event.nativeEvent.layout.width)}
    >
      <View style={[styles.route, { width: stops.length * STOP_CELL_WIDTH }]}>
        <View
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        >
          {stops.slice(0, -1).map((stop, index) => {
            const startOffset = stopOffset(index);
            const endOffset = stopOffset(index + 1);
            const angle = Math.atan2(endOffset - startOffset, STOP_CELL_WIDTH) * 180 / Math.PI;
            return <View
              key={`${stop.weekStart}-line`}
              style={[
                styles.routeLine,
                {
                  left: STOP_CELL_WIDTH * (index + 0.5),
                  top: ROUTE_LINE_CENTER + (startOffset + endOffset) / 2 - 1,
                  transform: [{ rotate: `${angle}deg` }],
                },
              ]}
            />;
          })}
        </View>

        {stops.map((stop, index) => {
          const isSelected = selectedStop?.weekStart === stop.weekStart;
          const isCurrent = currentStop?.weekStart === stop.weekStart;
          const completed = completedCount(stop.assignments, resolutions);
          return <View
            key={stop.weekStart}
            style={styles.stopCell}
            onLayout={(event) => {
              const { x, width } = event.nativeEvent.layout;
              stopLayouts.current.set(stop.weekStart, { x, width });
              setLayoutVersion((version) => version + 1);
            }}
          >
            <View style={styles.stopState}>
              {isCurrent && <AppText variant="meta" style={styles.currentLabel}>THIS WEEK</AppText>}
              {isSelected && <AppText variant="meta" style={styles.selectedLabel}>SELECTED</AppText>}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Shows this week's saved workouts."
              accessibilityLabel={stopAccessibilityLabel(stop, completed, isSelected, isCurrent)}
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelectWeek(stop.weekStart)}
              style={({ pressed }) => [styles.stopTarget, { transform: [{ translateY: stopOffset(index) }] }, pressed && styles.pressed]}
            >
              <View style={[
                styles.stopMarker,
                completed === stop.assignments.length && stop.assignments.length > 0 && styles.stopMarkerComplete,
                isCurrent && styles.stopMarkerCurrent,
                isSelected && styles.stopMarkerSelected,
              ]}>
                {completed > 0 && completed === stop.assignments.length && <View style={styles.stopMarkerFill} />}
              </View>
              <AppText variant="meta" style={[styles.stopDate, isCurrent && styles.currentDate, isSelected && styles.selectedDate]}>
                {formatDate(stop.weekStart, { month: 'short', day: 'numeric' }).toUpperCase()}
              </AppText>
            </Pressable>
          </View>;
        })}
      </View>
    </ScrollView>}
  </View>;
}

function stopOffset(index: number): number {
  return STOP_OFFSETS[index % STOP_OFFSETS.length] ?? 0;
}

function completedCount(assignments: readonly SessionAssignment[], resolutions: readonly SessionResolution[]): number {
  return assignments.filter((assignment) => resolutions.some((resolution) =>
    resolution.kind === 'completed'
    && resolution.sessionId === assignment.logicalSessionId
    && resolution.revisionId === assignment.revisionId,
  )).length;
}

function formatDate(date: DateOnly, options: Intl.DateTimeFormatOptions): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, options);
}

function formatWeekRange(start: DateOnly, end: DateOnly): string {
  return `${formatDate(start, { month: 'short', day: 'numeric' })} – ${formatDate(end, { month: 'short', day: 'numeric' })}`;
}

function stopAccessibilityLabel(stop: PublishedWeekStop, completed: number, selected: boolean, current: boolean): string {
  const count = stop.assignments.length;
  const states = [current ? 'current week' : null, selected ? 'selected' : null].filter(Boolean);
  return [
    `Week of ${formatDate(stop.weekStart, { month: 'long', day: 'numeric' })} to ${formatDate(stop.weekEnd, { month: 'long', day: 'numeric' })}`,
    `${count} workout${count === 1 ? '' : 's'} saved`,
    `${completed} completed`,
    ...states,
  ].join('. ');
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: journey.canvas,
    borderColor: journey.divider,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    overflow: 'hidden',
    padding: spacing.md,
  },
  header: { alignItems: 'flex-start', flexDirection: 'row', gap: spacing.sm, justifyContent: 'space-between' },
  headerCopy: { flex: 1, gap: 2 },
  eyebrow: { color: journey.moss },
  title: { color: journey.ink },
  detail: { color: journey.mutedInk, fontSize: 14, lineHeight: 20 },
  countBubble: {
    alignItems: 'center',
    backgroundColor: journey.surface,
    borderColor: journey.divider,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    minWidth: 62,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  countValue: { color: journey.ink, fontSize: 22, lineHeight: 26 },
  countLabel: { color: journey.mutedInk, fontSize: 10, lineHeight: 13 },
  route: { height: ROUTE_HEIGHT, position: 'relative' },
  routeLine: { backgroundColor: journey.ink, height: 2, opacity: 0.16, position: 'absolute', width: STOP_CELL_WIDTH },
  stopCell: { alignItems: 'center', height: ROUTE_HEIGHT, paddingTop: 2, width: STOP_CELL_WIDTH },
  stopState: { alignItems: 'center', gap: 1, height: 30, justifyContent: 'flex-end' },
  currentLabel: { color: journey.moss, fontSize: 9, letterSpacing: 0.6, lineHeight: 12 },
  selectedLabel: { color: journey.coral, fontSize: 9, letterSpacing: 0.6, lineHeight: 12 },
  stopTarget: { alignItems: 'center', gap: 3, minHeight: 56, minWidth: 64, paddingHorizontal: spacing.xxs, paddingVertical: 2 },
  stopMarker: {
    alignItems: 'center',
    backgroundColor: journey.surface,
    borderColor: journey.ink,
    borderRadius: 11,
    borderWidth: 2,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  stopMarkerComplete: { borderColor: journey.moss },
  stopMarkerCurrent: { borderColor: journey.moss },
  stopMarkerSelected: { borderColor: journey.coral, borderWidth: 3 },
  stopMarkerFill: { backgroundColor: journey.moss, borderRadius: 5, height: 10, width: 10 },
  stopDate: { color: journey.ink, fontSize: 11, fontWeight: '700', lineHeight: 14 },
  currentDate: { color: journey.moss },
  selectedDate: { color: journey.coral },
  pressed: { opacity: 0.7 },
});
