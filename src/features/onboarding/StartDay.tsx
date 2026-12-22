import { MotionPressable, useMotionEnabled } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DateWheel, WHEEL_HEIGHT, WHEEL_ROW_HEIGHT } from './DateWheel';
import {
  dateFromClampedParts,
  dateFromDateOnly,
  daysInMonth,
  formatLocalDateOnly,
  startDateOptions,
} from './dateOnly';

const INK = '#211F1C';
const MUTED = '#68615B';
const PAGE = '#FCFAF6';
const PANEL = '#FFFFFF';
const LINE = '#E9E2D9';
const ORANGE = '#C44209';
const PEACH = '#FFF0E3';
const BACKDROP = 'rgba(33, 31, 28, 0.46)';

const SHEET_MAX_WIDTH = 560;
const SHEET_PADDING = 18;
const DAY_WIDTH = 54;
const YEAR_WIDTH = 82;
const WHEEL_GAP = 6;
const FULL_MONTH_MIN_WIDTH = 124;

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type Draft = { year: number; month: number; day: number };

function atNoon(date: Date): Date {
  const next = new Date(date);
  next.setHours(12, 0, 0, 0);
  return next;
}

function parseDateOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = dateFromDateOnly(value);
  return formatLocalDateOnly(parsed) === value ? atNoon(parsed) : null;
}

function shortDate(date: Date): string {
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()] ?? ''}`;
}

function fullDate(date: Date): string {
  return `${WEEKDAYS[date.getDay()] ?? ''} ${date.getDate()} ${MONTHS[date.getMonth()] ?? ''} ${date.getFullYear()}`;
}

/** 1900-2100, plus an out-of-range saved year so old outliers still open on their own value. */
function buildYears(savedYear: number): string[] {
  const years: number[] = [];
  for (let year = 1900; year <= 2100; year += 1) years.push(year);
  if (savedYear < 1900) years.unshift(savedYear);
  else if (savedYear > 2100) years.push(savedYear);
  return years.map(String);
}

function StartDateSheet({
  initialDate,
  motionEnabled,
  onCancel,
  onDone,
}: {
  initialDate: Date;
  motionEnabled: boolean;
  onCancel: () => void;
  onDone: (date: Date) => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [years] = useState(() => buildYears(initialDate.getFullYear()));
  const [draft, setDraft] = useState<Draft>(() => ({
    year: initialDate.getFullYear(),
    month: initialDate.getMonth(),
    day: initialDate.getDate(),
  }));
  // Authoritative draft: wheel events update it synchronously so Done can never read a lagging render.
  const draftRef = useRef(draft);

  const selectDraft = useCallback((next: Draft) => {
    const current = draftRef.current;
    if (current.year === next.year && current.month === next.month && current.day === next.day) return;
    draftRef.current = next;
    setDraft(next);
    haptic('selection');
  }, []);

  const selectDay = useCallback(
    (row: number) => {
      const current = draftRef.current;
      const day = row + 1;
      if (day < 1 || day > daysInMonth(current.year, current.month)) return;
      selectDraft({ ...current, day });
    },
    [selectDraft],
  );

  const selectMonth = useCallback(
    (monthIndex: number) => {
      const current = draftRef.current;
      const next = dateFromClampedParts(current.year, monthIndex, current.day);
      selectDraft({ year: next.getFullYear(), month: next.getMonth(), day: next.getDate() });
    },
    [selectDraft],
  );

  const selectYear = useCallback(
    (row: number) => {
      const label = years[row];
      if (label === undefined) return;
      const current = draftRef.current;
      const next = dateFromClampedParts(Number(label), current.month, current.day);
      selectDraft({ year: next.getFullYear(), month: next.getMonth(), day: next.getDate() });
    },
    [selectDraft, years],
  );

  const dayCount = daysInMonth(draft.year, draft.month);
  const dayOptions = useMemo(() => Array.from({ length: dayCount }, (_, index) => String(index + 1)), [dayCount]);
  const monthWidth = Math.min(width, SHEET_MAX_WIDTH) - SHEET_PADDING * 2 - DAY_WIDTH - YEAR_WIDTH - WHEEL_GAP * 2;
  const monthOptions = monthWidth >= FULL_MONTH_MIN_WIDTH ? MONTHS : MONTHS_SHORT;
  const liveDate = dateFromClampedParts(draft.year, draft.month, draft.day);

  const handleDone = () => {
    const current = draftRef.current;
    onDone(dateFromClampedParts(current.year, current.month, current.day));
  };

  return (
    <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View style={styles.toolbar}>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Cancel date selection"
          onPress={onCancel}
          style={({ pressed }) => [styles.sheetAction, pressed && styles.actionPressed]}
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </MotionPressable>
        <Text style={styles.sheetTitle}>Start date</Text>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Save date"
          onPress={handleDone}
          style={({ pressed }) => [styles.sheetAction, pressed && styles.actionPressed]}
        >
          <Text style={styles.doneText}>Done</Text>
        </MotionPressable>
      </View>

      <Text style={styles.sheetSubtitle} accessibilityLiveRegion="polite" numberOfLines={1}>
        {fullDate(liveDate)}
      </Text>

      <View style={styles.columnLabels} pointerEvents="none">
        <Text style={[styles.columnLabel, styles.dayWheel]}>Day</Text>
        <Text style={[styles.columnLabel, styles.monthWheel]}>Month</Text>
        <Text style={[styles.columnLabel, styles.yearWheel]}>Year</Text>
      </View>

      <View style={styles.wheelArea}>
        <View style={styles.band} pointerEvents="none" />
        <View style={styles.wheelRow}>
          <DateWheel
            label="Day"
            options={dayOptions}
            index={draft.day - 1}
            onChange={selectDay}
            motionEnabled={motionEnabled}
            style={styles.dayWheel}
          />
          <DateWheel
            label="Month"
            options={monthOptions}
            index={draft.month}
            onChange={selectMonth}
            motionEnabled={motionEnabled}
            style={styles.monthWheel}
          />
          <DateWheel
            label="Year"
            options={years}
            index={years.indexOf(String(draft.year))}
            onChange={selectYear}
            motionEnabled={motionEnabled}
            style={styles.yearWheel}
          />
        </View>
      </View>
    </View>
  );
}

export function StartDay({
  value,
  onChange,
  now = new Date(),
}: {
  value: string;
  onChange: (date: string) => void;
  now?: Date;
}) {
  const motionEnabled = useMotionEnabled();
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  const selected = parseDateOnly(value);
  const [openDate, setOpenDate] = useState(() => atNoon(selected ?? now));
  const picks = startDateOptions(now);

  const openPicker = () => {
    setOpenDate(atNoon(selected ?? now));
    setSession((count) => count + 1);
    setOpen(true);
  };

  const closePicker = () => setOpen(false);

  const choose = (date: Date) => {
    const next = formatLocalDateOnly(atNoon(date));
    if (value !== next) haptic('selection');
    onChange(next);
    setOpen(false);
  };

  const month = selected
    ? `${MONTHS[selected.getMonth()] ?? ''} ${selected.getFullYear()}`.toUpperCase()
    : 'MY START DATE';
  const weekday = selected ? (WEEKDAYS[selected.getDay()] ?? '') : '';

  return (
    <View style={styles.root}>
      <MotionPressable
        accessibilityRole="button"
        accessibilityLabel={selected ? `Start date, ${fullDate(selected)}. Change date` : 'Pick a start date'}
        accessibilityHint={
          selected ? 'Opens the date wheel to change the start date' : 'Opens the date wheel to pick a start date'
        }
        accessibilityState={{ expanded: open }}
        onPress={openPicker}
        style={({ pressed }) => [styles.leaf, pressed && styles.leafPressed]}
      >
        <View style={styles.tabs} pointerEvents="none">
          <View style={styles.tab} />
          <View style={styles.tab} />
        </View>

        <View style={styles.monthStrip}>
          <Text style={styles.monthText} numberOfLines={1}>
            {month}
          </Text>
          <View style={styles.stripDetail} pointerEvents="none">
            <View style={styles.stripDot} />
            <View style={styles.stripDot} />
          </View>
        </View>

        {selected ? (
          <View style={styles.body}>
            <View style={styles.dateLine}>
              <Text style={styles.day}>{selected.getDate()}</Text>
              <View style={styles.rule} />
              <View style={styles.dateMeta}>
                <Text style={styles.weekday}>{weekday}</Text>
                <Text style={styles.change}>Change date</Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={[styles.body, styles.emptyBody]}>
            <View style={styles.emptyArt}>
              <View style={styles.emptyTabs}>
                <View style={styles.emptyTab} />
                <View style={styles.emptyTab} />
              </View>
              <View style={styles.emptyCalendar}>
                <View style={styles.emptyCalendarBar} />
                <View style={styles.dotGrid}>
                  {Array.from({ length: 6 }, (_, index) => (
                    <View key={index} style={styles.dot} />
                  ))}
                </View>
              </View>
            </View>
            <Text style={styles.emptyTitle}>Pick a date</Text>
            <Text style={styles.change}>Open date picker</Text>
          </View>
        )}
      </MotionPressable>

      <Modal
        visible={open}
        transparent
        statusBarTranslucent
        animationType={motionEnabled ? 'slide' : 'none'}
        onRequestClose={closePicker}
      >
        <View style={styles.modalRoot}>
          <Pressable
            style={styles.backdrop}
            accessibilityRole="button"
            accessibilityLabel="Dismiss date picker"
            onPress={closePicker}
          />
          <StartDateSheet
            key={session}
            initialDate={openDate}
            motionEnabled={motionEnabled}
            onCancel={closePicker}
            onDone={choose}
          />
        </View>
      </Modal>

      <View style={styles.quickRow}>
        {picks.map((pick) => {
          const active = value === formatLocalDateOnly(pick.date);
          return (
            <MotionPressable
              key={pick.label}
              accessibilityRole="button"
              accessibilityLabel={`${pick.a11y}, ${fullDate(pick.date)}`}
              accessibilityState={{ selected: active }}
              onPress={() => choose(pick.date)}
              style={({ pressed }) => [styles.pick, active && styles.pickActive, pressed && styles.pickPressed]}
            >
              <Text style={[styles.pickLabel, active && styles.pickLabelActive]}>{pick.label}</Text>
              <Text style={[styles.pickMeta, active && styles.pickMetaActive]}>{shortDate(pick.date)}</Text>
            </MotionPressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',

    maxWidth: 560,
    alignSelf: 'center',
    backgroundColor: PAGE,
  },
  leaf: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: LINE,
    borderRadius: 24,
    backgroundColor: PANEL,
    overflow: 'visible',
    shadowColor: '#4B3724',
    shadowOpacity: 0.09,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 9 },
    elevation: 3,
  },
  leafPressed: { opacity: 0.93 },
  tabs: {
    position: 'absolute',
    top: -8,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    zIndex: 2,
  },
  tab: {
    width: 13,
    height: 18,
    borderRadius: 5,

    borderWidth: 1,
    borderColor: LINE,
    backgroundColor: '#E8DBCE',
  },
  monthStrip: {
    minHeight: 40,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: ORANGE,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 1,
  },
  monthText: {
    color: PANEL,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  stripDetail: { marginLeft: 'auto', flexDirection: 'row', gap: 5 },
  stripDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: PANEL, opacity: 0.7 },
  body: {
    minHeight: 196,
    paddingHorizontal: 22,
    paddingVertical: 18,
    justifyContent: 'center',
  },
  dateLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' },
  day: {
    color: INK,
    fontSize: 70,
    lineHeight: 76,
    fontWeight: '600',
    letterSpacing: -3.5,
    fontVariant: ['tabular-nums'],
  },
  rule: {
    width: 1,
    height: 58,
    marginHorizontal: 18,
    backgroundColor: PEACH,
    borderRadius: 1,
  },
  dateMeta: { flexShrink: 1 },
  weekday: {
    color: INK,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  change: {
    color: ORANGE,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: 0.1,
    marginTop: 7,
  },
  emptyBody: { alignItems: 'center' },
  emptyArt: { alignItems: 'center', marginBottom: 12 },
  emptyTabs: { flexDirection: 'row', gap: 10, zIndex: 1 },
  emptyTab: {
    width: 8,
    height: 9,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: ORANGE,
    backgroundColor: PAGE,
  },
  emptyCalendar: {
    width: 84,
    height: 62,
    marginTop: -1,
    borderWidth: 1.5,
    borderColor: ORANGE,
    borderRadius: 12,
    backgroundColor: PANEL,
    paddingTop: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  emptyCalendarBar: { width: '100%', height: 1, backgroundColor: ORANGE, marginBottom: 8 },
  dotGrid: { width: 42, flexDirection: 'row', flexWrap: 'wrap', gap: 5, justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 3.5, backgroundColor: '#FFAA77' },
  emptyTitle: {
    color: INK,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: BACKDROP },
  sheet: {
    width: '100%',
    maxWidth: SHEET_MAX_WIDTH,
    alignSelf: 'center',
    paddingTop: 10,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: PANEL,
    shadowColor: INK,
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
    elevation: 16,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  sheetAction: {
    minWidth: 72,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPressed: { opacity: 0.55 },
  cancelText: { color: MUTED, fontSize: 16, fontWeight: '600' },
  sheetTitle: {
    flex: 1,
    color: INK,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  doneText: { color: ORANGE, fontSize: 16, fontWeight: '700' },
  sheetSubtitle: {
    marginTop: 2,
    marginBottom: 12,
    paddingHorizontal: SHEET_PADDING,
    color: ORANGE,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    letterSpacing: 0.1,
    textAlign: 'center',
  },
  columnLabels: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: WHEEL_GAP,
    paddingHorizontal: SHEET_PADDING,
    marginBottom: 2,
  },
  columnLabel: {
    color: MUTED,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    textAlign: 'center',
    opacity: 0.75,
  },
  dayWheel: { width: DAY_WIDTH },
  monthWheel: { flex: 1 },
  yearWheel: { width: YEAR_WIDTH },
  wheelArea: {
    height: WHEEL_HEIGHT,
    marginHorizontal: SHEET_PADDING,
    justifyContent: 'center',
  },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: (WHEEL_HEIGHT - WHEEL_ROW_HEIGHT) / 2,
    height: WHEEL_ROW_HEIGHT,
    borderRadius: 15,
    backgroundColor: PEACH,
  },
  wheelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: WHEEL_GAP,
    height: WHEEL_HEIGHT,
  },
  quickRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  pick: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: LINE,
    backgroundColor: PANEL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickActive: { borderColor: ORANGE, backgroundColor: PEACH },
  pickPressed: { opacity: 0.82 },
  pickLabel: {
    color: INK,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: -0.1,
    textAlign: 'center',
  },
  pickLabelActive: { color: ORANGE },
  pickMeta: {
    color: MUTED,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginTop: 2,
    textAlign: 'center',
  },
  pickMetaActive: { color: ORANGE },
});
