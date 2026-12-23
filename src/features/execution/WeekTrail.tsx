import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';

export type TrailItem = {
  id: string;
  date: string;
  title: string;
  target: string | null;
  status: string | null;
  done: boolean;
  locked: boolean;
  next: boolean;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel: string;
};

type WeekTrailProps = {
  items: TrailItem[];
  week: number;
  weeks: number;
  goal: string;
  onWeekChange: (week: number) => void;
};

const INK = '#241F1B';
const ORANGE = '#F26A1B';
const ORANGE_DARK = '#AC400A';
const BURNT = '#B34812';
const GREEN = '#216C4D';
const MUTED = '#71665D';
const TRACK = '#E4DAD0';
const ROW_GAP = 12;
const TRACK_BRIDGE = ROW_GAP / 2 + 0.5;
const heroGradient = {
  backgroundColor: '#FFE6C8',
  backgroundImage: 'linear-gradient(120deg, #FFF0DC, #FFD3AD)',
};

function formatDayLabel(value: string): string {
  return new Date(value + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

function formatDateRange(items: TrailItem[]): string {
  const dates = [items[0]?.date, items.at(-1)?.date].filter(Boolean);
  return [...new Set(dates)].map(value => new Date(value + 'T12:00:00')
    .toLocaleDateString(undefined, { month: 'short', day: 'numeric' })).join(' – ');
}

function ChevronGlyph({ color, direction = 'right' }: { color: string; direction?: 'left' | 'right' }) {
  return (
    <View
      style={[
        styles.chevron,
        direction === 'left' ? styles.chevronLeft : styles.chevronRight,
        { borderColor: color },
      ]}
    />
  );
}

function LockGlyph() {
  return (
    <View style={styles.lock} pointerEvents="none">
      <View style={styles.lockShackle} />
      <View style={styles.lockBody}>
        <View style={styles.lockKeyhole} />
      </View>
    </View>
  );
}

function Medal({ earned }: { earned: boolean }) {
  return (
    <View
      style={styles.medalWrap}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Text allowFontScaling={false} style={[styles.sparkle, styles.sparkleOne]}>✦</Text>
      <Text allowFontScaling={false} style={[styles.sparkle, styles.sparkleTwo]}>✦</Text>

      <View style={styles.medalTilt}>
        <View style={[styles.ribbonTail, styles.ribbonTailLeft]}>
          <View style={styles.ribbonFold} />
          <View style={[styles.ribbonBody, styles.ribbonBodyLeft]}>
            <View style={styles.ribbonSheen} />
            <View style={styles.ribbonHem} />
          </View>
        </View>
        <View style={[styles.ribbonTail, styles.ribbonTailRight]}>
          <View style={styles.ribbonFold} />
          <View style={[styles.ribbonBody, styles.ribbonBodyRight]}>
            <View style={styles.ribbonSheen} />
            <View style={styles.ribbonHem} />
          </View>
        </View>

        <View style={styles.medalDisc}>
          <View style={styles.medalRim}>
            <View style={styles.medalCore}>
              <Text
                allowFontScaling={false}
                style={[styles.medalGlyph, earned ? styles.medalCheck : null]}
              >
                {earned ? '✓' : '★'}
              </Text>
            </View>
          </View>
          <View pointerEvents="none" style={styles.medalGlint} />
        </View>
      </View>
    </View>
  );
}

function Checkpoint({
  number,
  done,
  next,
  selected,
}: {
  number: number;
  done: boolean;
  next: boolean;
  selected: boolean;
}) {
  if (done) {
    return (
      <View style={styles.checkpointSlot}>
        <View style={[styles.checkpointCircle, styles.checkpointDone]}>
          <View style={styles.checkMark} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.checkpointSlot, next ? styles.checkpointHalo : null]}>
      <View
        style={[
          styles.checkpointCircle,
          next ? styles.checkpointNext : styles.checkpointFuture,
          selected && !next ? styles.checkpointSelected : null,
        ]}
      >
        <Text
          allowFontScaling={false}
          style={[
            styles.checkpointNumber,
            next ? styles.checkpointNumberNext : styles.checkpointNumberFuture,
          ]}
        >
          {number}
        </Text>
      </View>
    </View>
  );
}

function WorkoutRow({
  item,
  number,
  isFirst,
  isLast,
}: {
  item: TrailItem;
  number: number;
  isFirst: boolean;
  isLast: boolean;
}) {
  const isDone = item.done;
  const isNext = item.next && !isDone;
  const dateLabel = formatDayLabel(item.date);
  const statusLabel = item.status ? item.status.trim() : '';
  const targetLabel = item.target ? item.target.trim() : '';
  const showTarget = !item.locked && targetLabel.length > 0;
  const showMeta = dateLabel.length > 0 || statusLabel.length > 0;
  const statusColor = isDone
    ? GREEN
    : isNext
      ? ORANGE_DARK
      : item.locked
        ? '#695F54'
        : MUTED;
  const chevronColor = isNext ? ORANGE_DARK : item.selected ? INK : '#B6A99C';

  return (
    <Pressable
      onPress={item.onPress}
      accessibilityRole="button"
      accessibilityLabel={item.accessibilityLabel}
      accessibilityState={{ selected: item.selected }}
      style={[styles.row, isLast ? styles.rowLast : null]}
    >
      {({ pressed }) => (
        <>
          <View style={styles.rail} pointerEvents="none">
            {!isFirst ? <View style={[styles.trackSegment, styles.trackUpper]} /> : null}
            {!isLast ? <View style={[styles.trackSegment, styles.trackLower]} /> : null}
            <Checkpoint
              number={number}
              done={isDone}
              next={isNext}
              selected={item.selected}
            />
          </View>

          <View
            style={[
              styles.card,
              item.selected && !isNext ? styles.cardSelected : null,
              isNext ? styles.cardNext : null,
              pressed ? styles.cardPressed : null,
            ]}
          >
            <View style={styles.cardBody}>
              {showMeta ? (
                <View style={styles.metaRow}>
                  {dateLabel.length > 0 ? (
                    <Text style={styles.metaDate} maxFontSizeMultiplier={1.6}>
                      {dateLabel}
                    </Text>
                  ) : null}
                  {dateLabel.length > 0 && statusLabel.length > 0 ? (
                    <View style={styles.metaDot} />
                  ) : null}
                  {statusLabel.length > 0 ? (
                    <Text
                      style={[styles.metaStatus, { color: statusColor }]}
                      maxFontSizeMultiplier={1.6}
                    >
                      {statusLabel}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <Text
                style={[styles.cardTitle, isDone ? styles.cardTitleDone : null]}
                maxFontSizeMultiplier={1.5}
              >
                {item.title}
              </Text>

              {showTarget ? (
                <Text style={styles.cardTarget} maxFontSizeMultiplier={1.5}>
                  {targetLabel}
                </Text>
              ) : null}
            </View>

            <View style={styles.cardAccessory} pointerEvents="none">
              {item.locked ? (
                <LockGlyph />
              ) : (
                <ChevronGlyph color={chevronColor} />
              )}
            </View>
          </View>
        </>
      )}
    </Pressable>
  );
}

export function WeekTrail({ items, week, weeks, goal, onWeekChange }: WeekTrailProps) {
  const total = items.length;
  const doneCount = items.reduce((count, item) => count + (item.done ? 1 : 0), 0);
  const allDone = total > 0 && doneCount === total;
  const progressLabel =
    total === 0
      ? 'No workouts'
      : allDone
        ? 'Week complete'
        : `${doneCount} of ${total} complete`;
  const goalLabel = (goal ?? '').trim();
  const dateRange = formatDateRange(items);
  const previousDisabled = week <= 1;
  const nextDisabled = weeks <= 0 || week >= weeks;

  return (
    <View style={styles.root}>
      <View style={[styles.hero, heroGradient]}>


        <View style={styles.heroTop}>
          <View style={styles.heroTitleBlock}>
            {goalLabel.length > 0 ? (
              <Text style={styles.goal} maxFontSizeMultiplier={1.5}>
                {goalLabel}
              </Text>
            ) : null}
            <Text
              style={styles.weekTitle}
              accessibilityRole="header"
              accessibilityLabel={`Week ${week} of ${weeks}`}
              maxFontSizeMultiplier={1.4}
            >
              Week {week}
              <Text style={styles.weekOf}> of {weeks}</Text>
            </Text>
          </View>

          <View style={styles.weekNav}>
            <Pressable
              onPress={() => onWeekChange(week - 1)}
              disabled={previousDisabled}
              accessibilityRole="button"
              accessibilityLabel="Previous week"
              accessibilityState={{ disabled: previousDisabled }}
              hitSlop={6}
              style={({ pressed }) => [
                styles.navButton,
                previousDisabled ? styles.navButtonDisabled : null,
                pressed && !previousDisabled ? styles.navButtonPressed : null,
              ]}
            >
              <ChevronGlyph
                direction="left"
                color={previousDisabled ? '#C7B8AA' : INK}
              />
            </Pressable>

            <Pressable
              onPress={() => onWeekChange(week + 1)}
              disabled={nextDisabled}
              accessibilityRole="button"
              accessibilityLabel="Next week"
              accessibilityState={{ disabled: nextDisabled }}
              hitSlop={6}
              style={({ pressed }) => [
                styles.navButton,
                nextDisabled ? styles.navButtonDisabled : null,
                pressed && !nextDisabled ? styles.navButtonPressed : null,
              ]}
            >
              <ChevronGlyph color={nextDisabled ? '#C7B8AA' : INK} />
            </Pressable>
          </View>
        </View>

        <View style={styles.heroBottom}>
          <View style={styles.progressBlock}>
            <Text style={styles.progressLabel} maxFontSizeMultiplier={1.5}>
              {progressLabel}
            </Text>
            <View
              style={styles.segmentTrack}
              accessible={false}
              importantForAccessibility="no-hide-descendants"
            >
              {items.map((item) => (
                <View
                  key={`segment-${item.id}`}
                  style={[
                    styles.segment,
                    item.done ? styles.segmentDone : styles.segmentTodo,
                  ]}
                />
              ))}
            </View>
          </View>

          <Medal earned={allDone} />
        </View>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Workouts
        </Text>
        {dateRange.length > 0 ? (
          <Text
            style={styles.dateRange}
            maxFontSizeMultiplier={1.4}
            accessibilityLabel={dateRange.replace(' – ', ' to ')}
          >
            {dateRange}
          </Text>
        ) : null}
      </View>

      {total > 0 ? (
        <View style={styles.list}>
          {items.map((item, index) => (
            <WorkoutRow
              key={item.id}
              item={item}
              number={index + 1}
              isFirst={index === 0}
              isLast={index === total - 1}
            />
          ))}
        </View>
      ) : (
        <View style={styles.emptyState}>
          <View style={styles.emptyBadge}>
            <View style={styles.emptyBadgeDot} />
          </View>
          <Text style={styles.emptyTitle} maxFontSizeMultiplier={1.5}>
            No workouts scheduled
          </Text>
          <Text style={styles.emptyText} maxFontSizeMultiplier={1.5}>
            {weeks > 1
              ? 'Move to another week to keep training.'
              : 'New sessions will show up here once they’re added.'}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%', paddingBottom: 28 },

  /* Hero panel */
  hero: { borderRadius: 24, overflow: 'hidden', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 14 },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', columnGap: 10 },
  heroTitleBlock: { flex: 1, minWidth: 0 },
  goal: { fontSize: 11, lineHeight: 15, fontWeight: '800', letterSpacing: 1.5, textTransform: 'uppercase', color: BURNT, marginBottom: 3 },
  weekTitle: { fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.9, color: INK },
  weekOf: { fontSize: 15, fontWeight: '700', letterSpacing: 0, color: '#6E5846' },
  weekNav: { flexDirection: 'row', columnGap: 8, flexShrink: 0, marginTop: 1 },
  navButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#8E4B1C',
    shadowOpacity: 0.14,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  navButtonDisabled: { opacity: 0.64 },
  navButtonPressed: { backgroundColor: '#FFF6EE', transform: [{ scale: 0.94 }] },
  chevron: { width: 9, height: 9, borderTopWidth: 2, borderRightWidth: 2, backgroundColor: 'transparent' },
  chevronRight: { marginLeft: -5.5, transform: [{ rotate: '45deg' }] },
  chevronLeft: { marginLeft: 5.5, transform: [{ rotate: '-135deg' }] },
  heroBottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 8, marginTop: 16 },
  progressBlock: { flex: 1, minWidth: 0, paddingBottom: 12 },
  progressLabel: { fontSize: 16, lineHeight: 21, fontWeight: '800', letterSpacing: -0.25, color: INK, marginBottom: 11 },
  segmentTrack: { width: '100%', height: 8, flexDirection: 'row', alignItems: 'center', columnGap: 5 },
  segment: { flex: 1, minWidth: 2, height: 8, borderRadius: 4 },
  segmentDone: { backgroundColor: ORANGE },
  segmentTodo: { backgroundColor: '#FFFFFF' },

  /* Medal illustration */
  medalWrap: { width: 96, height: 106, position: 'relative', flexShrink: 0 },
  sparkle: {
    position: 'absolute',
    fontWeight: '700',
    color: '#FFF9EC',
    includeFontPadding: false,
    textShadowColor: 'rgba(155, 72, 18, 0.28)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  sparkleOne: { top: 8, left: 2, fontSize: 14, lineHeight: 16, opacity: 0.95, transform: [{ rotate: '-12deg' }] },
  sparkleTwo: { top: 30, right: 0, fontSize: 9, lineHeight: 11, opacity: 0.8, transform: [{ rotate: '10deg' }] },
  medalTilt: { width: 96, height: 106, position: 'relative', transform: [{ rotate: '-7deg' }] },
  ribbonTail: { position: 'absolute', top: 56, width: 17, height: 46, zIndex: 0 },
  ribbonTailLeft: { left: 26, transform: [{ rotate: '18deg' }] },
  ribbonTailRight: { right: 26, transform: [{ rotate: '-18deg' }] },
  ribbonFold: { height: 14, backgroundColor: '#B84710', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  ribbonBody: { height: 33, marginTop: -1, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, overflow: 'hidden', position: 'relative' },
  ribbonBodyLeft: { backgroundColor: ORANGE },
  ribbonBodyRight: { backgroundColor: '#E85B12' },
  ribbonSheen: { position: 'absolute', left: 3, top: 0, bottom: 0, width: 3, backgroundColor: 'rgba(255,255,255,0.18)' },
  ribbonHem: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 6, backgroundColor: 'rgba(120, 42, 4, 0.18)' },
  medalDisc: {
    position: 'absolute',
    top: 4,
    left: 16,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EFA81E',
    borderWidth: 1.5,
    borderColor: '#FFE08A',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    shadowColor: '#8F4A08',
    shadowOpacity: 0.28,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
  },
  medalRim: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FFD35A',
    borderWidth: 1.5,
    borderColor: '#F3B233',
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalCore: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#E59A16',
    borderWidth: 1.5,
    borderColor: '#FFE7A6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalGlyph: {
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '900',
    color: '#FFF6D8',
    textAlign: 'center',
    includeFontPadding: false,
    textShadowColor: 'rgba(122, 66, 4, 0.55)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 1.5,
    marginTop: -1,
  },
  medalCheck: { fontSize: 23, lineHeight: 27, marginTop: -2 },
  medalGlint: {
    position: 'absolute',
    top: 6,
    left: 9,
    width: 16,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.45)',
    transform: [{ rotate: '-28deg' }],
  },

  /* Section heading */
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    columnGap: 12,
    marginTop: 24,
    marginBottom: 14,
    paddingHorizontal: 2,
  },
  sectionTitle: { fontSize: 22, lineHeight: 27, fontWeight: '800', letterSpacing: -0.5, color: INK, flexShrink: 0 },
  dateRange: {
    flexShrink: 1,
    textAlign: 'right',
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: MUTED,
    marginBottom: 3,
  },
  list: { width: '100%' },

  /* Workout rows */
  row: { flexDirection: 'row', alignItems: 'stretch', marginBottom: ROW_GAP },
  rowLast: { marginBottom: 0 },
  rail: { width: 46, position: 'relative', alignItems: 'center', justifyContent: 'center' },
  trackSegment: { position: 'absolute', left: 22, width: 2, borderRadius: 1, backgroundColor: TRACK, zIndex: 0 },
  trackUpper: { top: -TRACK_BRIDGE, bottom: '50%' },
  trackLower: { top: '50%', bottom: -TRACK_BRIDGE },
  checkpointSlot: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  checkpointHalo: { backgroundColor: '#FFE1CC' },
  checkpointCircle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  checkpointDone: {
    backgroundColor: GREEN,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#1D6B49',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  checkpointNext: {
    backgroundColor: ORANGE,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#AC400A',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  checkpointFuture: { backgroundColor: '#F0ECE7', borderWidth: 1, borderColor: '#DBD1C6' },
  checkpointSelected: { backgroundColor: '#FFFFFF', borderColor: '#BFAE9C' },
  checkpointNumber: { fontSize: 14, lineHeight: 18, fontWeight: '800', letterSpacing: -0.1, textAlign: 'center', includeFontPadding: false },
  checkpointNumberNext: { color: '#FFFFFF' },
  checkpointNumberFuture: { color: '#8F8276' },
  checkMark: {
    width: 8,
    height: 14,
    borderRightWidth: 2.4,
    borderBottomWidth: 2.4,
    borderColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
    marginTop: -5.5,
  },
  card: {
    flex: 1,
    minWidth: 0,
    minHeight: 96,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#F0E8DF',
    paddingVertical: 15,
    paddingLeft: 16,
    paddingRight: 12,
    shadowColor: '#3D2A17',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardSelected: { borderColor: '#D9C3AE', backgroundColor: '#FFFEFC', shadowOpacity: 0.08 },
  cardNext: {
    borderWidth: 1.5,
    borderColor: ORANGE,
    shadowColor: '#B34812',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  cardPressed: { opacity: 0.92, backgroundColor: '#FFFCF9', shadowOpacity: 0.04, transform: [{ scale: 0.985 }] },
  cardBody: { flex: 1, minWidth: 0 },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 7, rowGap: 2, marginBottom: 4 },
  metaDate: { fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 1.1, textTransform: 'uppercase', color: MUTED },
  metaDot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: '#CFC3B7' },
  metaStatus: { fontSize: 11, lineHeight: 14, fontWeight: '800', letterSpacing: 1.15, textTransform: 'uppercase', flexShrink: 1 },
  cardTitle: { fontSize: 19, lineHeight: 24, fontWeight: '800', letterSpacing: -0.35, color: INK },
  cardTitleDone: { color: '#3F3730' },
  cardTarget: { fontSize: 13.5, lineHeight: 18, fontWeight: '500', letterSpacing: -0.05, color: '#7B6F64', marginTop: 3 },
  cardAccessory: { width: 20, marginLeft: 8, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  lock: { width: 18, height: 21, alignItems: 'center', justifyContent: 'flex-end' },
  lockShackle: {
    width: 11,
    height: 10,
    borderWidth: 1.8,
    borderBottomWidth: 0,
    borderColor: '#695F54',
    borderTopLeftRadius: 5.5,
    borderTopRightRadius: 5.5,
    marginBottom: -1.5,
  },
  lockBody: { width: 16, height: 11, borderRadius: 3, backgroundColor: '#695F54', alignItems: 'center', justifyContent: 'center' },
  lockKeyhole: { width: 3, height: 4, borderRadius: 1.5, backgroundColor: 'rgba(255,255,255,0.92)' },

  /* Empty week */
  emptyState: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#F0E8DF',
    paddingVertical: 26,
    paddingHorizontal: 22,
    shadowColor: '#3D2A17',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  emptyBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFE8D8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyBadgeDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: ORANGE },
  emptyTitle: { fontSize: 17, lineHeight: 22, fontWeight: '800', letterSpacing: -0.2, color: INK, textAlign: 'center' },
  emptyText: { fontSize: 13.5, lineHeight: 19, fontWeight: '500', color: '#7B6F64', textAlign: 'center', marginTop: 5, maxWidth: 240 },
});
