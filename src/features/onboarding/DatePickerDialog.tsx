import { MotionPressable, useMotionEnabled } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import { useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/design/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DateWheel, WHEEL_HEIGHT } from './DateWheel';
import { dateFromClampedParts, daysInMonth } from './dateOnly';
import { DatePickerBackdropContext, supportsDatePickerBlur } from './datePickerBackdrop';

export const MONTHS = [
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
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const MUTED = '#68615B';
const ORANGE = '#C44209';
const BACKDROP = 'rgba(75,63,49,0.18)';

const CARD_MAX_WIDTH = 336;
const HORIZONTAL_GUTTER = 20;
const CARD_PADDING_HORIZONTAL = 17;
const CARD_TOP_PADDING = 19;
const CARD_BOTTOM_PADDING = 10;
const TITLE_LINE_HEIGHT = 20;
const TITLE_MARGIN_BOTTOM = 8;
const FOOTER_HEIGHT = 48;
const WHEEL_GAP = 4;
const FULL_MONTH_MIN_WIDTH = 110;
const CARD_HEIGHT =
  CARD_TOP_PADDING + TITLE_LINE_HEIGHT + TITLE_MARGIN_BOTTOM + WHEEL_HEIGHT + FOOTER_HEIGHT + CARD_BOTTOM_PADDING;

type Draft = { year: number; month: number; day: number };

/** 1900-2100, plus an out-of-range saved year so old outliers still open on their own value. */
function buildYears(savedYear: number): string[] {
  const years: number[] = [];
  for (let year = 1900; year <= 2100; year += 1) years.push(year);
  if (savedYear < 1900) years.unshift(savedYear);
  else if (savedYear > 2100) years.push(savedYear);
  return years.map(String);
}

export function DatePickerDialog({
  initialDate,
  onCancel,
  onDone,
  title = 'Select date',
}: {
  initialDate: Date;
  onCancel: () => void;
  onDone: (date: Date) => void;
  title?: string;
}) {
  const motionEnabled = useMotionEnabled();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const setDatePickerMounted = useContext(DatePickerBackdropContext);
  useLayoutEffect(() => {
    if (!setDatePickerMounted) return;
    setDatePickerMounted(true);
    return () => setDatePickerMounted(false);
  }, [setDatePickerMounted]);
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
  const dayOptions = useMemo(
    () => Array.from({ length: dayCount }, (_, index) => String(index + 1).padStart(2, '0')),
    [dayCount],
  );

  const sideInset = Math.max(insets.left, insets.right);
  const availableCardWidth = Math.max(0, width - sideInset * 2 - HORIZONTAL_GUTTER * 2);
  const cardWidth = Math.min(availableCardWidth, CARD_MAX_WIDTH);
  const monthColumnWidth =
    (cardWidth - CARD_PADDING_HORIZONTAL * 2 - WHEEL_GAP * 2) * (1.75 / (0.8 + 1.75 + 1.05));
  const monthOptions = monthColumnWidth >= FULL_MONTH_MIN_WIDTH && fontScale < 1.3 ? MONTHS : MONTHS_SHORT;

  const availableHeight = Math.max(0, height - insets.top - insets.bottom);
  const needsScroll = availableHeight < CARD_HEIGHT;
  const hasBlurredBackdrop = supportsDatePickerBlur && setDatePickerMounted !== null;

  const handleDone = () => {
    const current = draftRef.current;
    onDone(dateFromClampedParts(current.year, current.month, current.day));
  };

  const card = (
    <View style={styles.card} accessibilityViewIsModal>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>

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

      <View style={styles.footer}>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Cancel date selection"
          onPress={onCancel}
          style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </MotionPressable>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Save date"
          onPress={handleDone}
          style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
        >
          <Text style={styles.doneText}>Done</Text>
        </MotionPressable>
      </View>
    </View>
  );

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType={motionEnabled ? 'fade' : 'none'}
      onRequestClose={onCancel}
    >
      <View
        style={[
          styles.overlay,
          {
            paddingLeft: HORIZONTAL_GUTTER + sideInset,
            paddingRight: HORIZONTAL_GUTTER + sideInset,
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
          },
        ]}
      >
        <Pressable
          style={[styles.backdrop, hasBlurredBackdrop && styles.backdropBlurred]}
          accessibilityRole="button"
          accessibilityLabel="Dismiss date picker"
          onPress={onCancel}
        />
        {needsScroll ? (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {card}
          </ScrollView>
        ) : (
          card
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: BACKDROP },
  backdropBlurred: { backgroundColor: 'rgba(252,250,246,0.20)' },
  scroll: { flex: 1, width: '100%' },
  scrollContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    width: '100%',
    maxWidth: CARD_MAX_WIDTH,
    paddingTop: CARD_TOP_PADDING,
    paddingHorizontal: CARD_PADDING_HORIZONTAL,
    paddingBottom: CARD_BOTTOM_PADDING,
    borderRadius: 23,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#EFE8DF',
    backgroundColor: '#FFFFFF',
    shadowColor: '#4B3F31',
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  title: {
    color: MUTED,
    fontSize: 15,
    lineHeight: TITLE_LINE_HEIGHT,
    fontWeight: '500',
    textAlign: 'center',
    marginBottom: TITLE_MARGIN_BOTTOM,
  },
  wheelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: WHEEL_GAP,
    height: WHEEL_HEIGHT,
  },
  dayWheel: { flex: 0.8, minWidth: 0 },
  monthWheel: { flex: 1.75, minWidth: 0 },
  yearWheel: { flex: 1.05, minWidth: 0 },
  footer: {
    flexDirection: 'row',
    minHeight: FOOTER_HEIGHT,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#EFE9E0',
  },
  action: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPressed: { opacity: 0.55 },
  cancelText: { color: MUTED, fontSize: 16, fontWeight: '500' },
  doneText: { color: ORANGE, fontSize: 16, fontWeight: '700' },
});
