import { MotionPressable } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';
import { DatePickerDialog, MONTHS, MONTHS_SHORT, WEEKDAYS } from './DatePickerDialog';
import { dateFromDateOnly, formatLocalDateOnly, startDateOptions } from './dateOnly';

const INK = '#211F1C';
const MUTED = '#68615B';
const PAGE = '#FCFAF6';
const PANEL = '#FFFFFF';
const LINE = '#E9E2D9';
const ORANGE = '#C44209';
const PEACH = '#FFF0E3';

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

export function StartDay({
  value,
  onChange,
  now = new Date(),
}: {
  value: string;
  onChange: (date: string) => void;
  now?: Date;
}) {
  const [open, setOpen] = useState(false);
  const selected = parseDateOnly(value);
  const [openDate, setOpenDate] = useState(() => atNoon(selected ?? now));
  const picks = startDateOptions(now);

  const openPicker = () => {
    setOpenDate(atNoon(selected ?? now));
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
          </View>
        )}
      </MotionPressable>

      {open && (
        <DatePickerDialog initialDate={openDate} onCancel={closePicker} onDone={choose} title="Select start date" />
      )}

      <View style={styles.quickRow}>
        {picks.map((pick, index) => {
          const active = value === formatLocalDateOnly(pick.date);
          return (
            <MotionPressable
              key={pick.label}
              accessibilityRole="button"
              accessibilityLabel={`${pick.a11y}, ${fullDate(pick.date)}`}
              accessibilityState={{ selected: active }}
              onPress={() => choose(pick.date)}
              style={({ pressed }) => [
                styles.pick,
                index === picks.length - 1 && styles.widePick,
                active && styles.pickActive,
                pressed && styles.pickPressed,
              ]}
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
    minHeight: 148,
    paddingHorizontal: 22,
    paddingVertical: 12,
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
  emptyBody: { flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 },
  emptyArt: { alignItems: 'center' },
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
    textAlign: 'center',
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
  widePick: { flex: 1.25 },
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
