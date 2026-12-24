import { MotionPressable, Reveal, SegmentIndicator } from '@/design/Motion';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';

export type Filter = 'all' | 'run' | 'walk';

const OPTIONS: { label: string; value: Filter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Runs', value: 'run' },
  { label: 'Walks', value: 'walk' },
];

const gradient = { backgroundImage: 'linear-gradient(125deg, #FFF0DC, #FFD3AD)' };

export function HistoryOverview({
  days,
  distance,
  unit,
  time,
  count,
  filter,
  onFilter,
}: {
  days: { day: string; meters: number; label: string }[];
  distance: string;
  unit: string;
  time: string;
  count: number;
  filter: Filter;
  onFilter: (f: Filter) => void;
}) {
  const activityLabel = filter === 'all'
    ? count === 1 ? 'activity' : 'activities'
    : count === 1 ? filter : filter + 's';
  const max = Math.max(1, ...days.map((d) => d.meters));
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const selectedDay = selectedIndex === null ? null : days[selectedIndex] ?? null;

  return (
    <View>
      <View style={[styles.hero, gradient]}>
        <View style={styles.topRow}>
          <Text style={styles.kicker}>Last 7 days</Text>
          <Text
            style={[styles.hint, selectedDay && styles.hintSelected]}
            accessibilityLiveRegion="polite"
          >
            {selectedDay ? selectedDay.label : 'Tap a day'}
          </Text>
        </View>
        <View style={styles.distanceRow}>
          <Text
            style={styles.distance}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.55}
          >
            {distance}
          </Text>
          <Text style={styles.unit}>{unit}</Text>
        </View>
        <Text style={styles.meta}>
          {count} {activityLabel} · {time} active
        </Text>

        <View style={styles.chart}>
          {days.map((d, i) => {
            const fill = d.meters > 0 ? (d.meters / max) * 64 : 0;
            const last = i === days.length - 1;
            const isSelected = selectedIndex === i;
            return (
              <MotionPressable
                key={`${d.day}-${i}`}
                onPress={() => setSelectedIndex((current) => (current === i ? null : i))}
                accessibilityRole="button"
                accessibilityLabel={d.label}
                accessibilityState={{ selected: isSelected }}
                style={styles.col}
              >
                <View style={[styles.track, isSelected && styles.trackSelected]}>
                  {fill > 0 ? <Reveal variant="bar" delay={i * 22} style={[styles.fill, { height: fill }]} /> : null}
                </View>
                <Text
                  style={[
                    styles.day,
                    last && styles.dayLast,
                    isSelected && styles.daySelected,
                  ]}
                >
                  {d.day.toUpperCase()}
                </Text>
              </MotionPressable>
            );
          })}
        </View>
      </View>

      <Text style={styles.heading}>Activities</Text>
      <View style={styles.segments} accessibilityRole="tablist">
        <SegmentIndicator count={OPTIONS.length} index={OPTIONS.findIndex(item => item.value === filter)} style={styles.segmentOn} />
        {OPTIONS.map((option) => {
          const selected = filter === option.value;
          return (
            <MotionPressable
              key={option.value}
              onPress={() => onFilter(option.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                styles.segment,
                pressed && styles.segmentPressed,
              ]}
            >
              <Text style={[styles.segText, selected && styles.segTextOn]}>
                {option.label}
              </Text>
            </MotionPressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 26, padding: 18, overflow: 'hidden', backgroundColor: '#FFF0DC' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, flexWrap: 'wrap' },
  kicker: { flexShrink: 0, fontSize: 11, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase', color: '#8F3608' },
  hint: { flexShrink: 1, fontSize: 12, fontWeight: '600', color: '#6B4A32', textAlign: 'right', fontVariant: ['tabular-nums'] },
  hintSelected: { color: '#8F3608', fontWeight: '700' },
  distanceRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 10 },
  distance: { fontSize: 52, lineHeight: 58, fontWeight: '800', letterSpacing: -1.8, color: '#201A14', fontVariant: ['tabular-nums'], flexShrink: 1 },
  unit: { fontSize: 20, fontWeight: '700', color: '#8F3608', marginLeft: 6 },
  meta: { fontSize: 14, fontWeight: '500', color: '#6B4A32', marginTop: 4 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', width: '100%', marginTop: 20 },
  col: { flex: 1, alignItems: 'center' },
  track: { width: 16, height: 64, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.55)', justifyContent: 'flex-end', overflow: 'hidden' },
  trackSelected: { backgroundColor: 'rgba(217,102,31,0.22)' },
  fill: { width: '100%', borderRadius: 8, backgroundColor: '#FF6A1A' },
  day: { fontSize: 11, fontWeight: '600', color: '#684A36', marginTop: 7 },
  dayLast: { color: '#8F3608', fontWeight: '800' },
  daySelected: { color: '#8F3608', fontWeight: '800' },
  heading: { fontSize: 22, fontWeight: '700', color: '#201A14', marginTop: 22, marginBottom: 12, letterSpacing: -0.3 },
  segments: { flexDirection: 'row', backgroundColor: '#EEE9E1', borderRadius: 999, padding: 4 },
  segment: { flex: 1, minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: '#FFFFFF', shadowColor: '#C2410C', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  segmentPressed: { opacity: 0.82 },
  segText: { fontSize: 15, fontWeight: '600', color: '#6D655C' },
  segTextOn: { color: '#A8430D', fontWeight: '700' },
});
