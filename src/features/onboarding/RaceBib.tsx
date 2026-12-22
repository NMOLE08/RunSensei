import { MotionPressable, Reveal } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import type { AssessmentGoal as Goal } from '@/domain/assessment/types';
export type { Goal };

const C = {
  ink: '#211F1C',
  muted: '#68615B',
  page: '#FCFAF6',
  panel: '#FFFFFF',
  line: '#E9E2D9',
  active: '#C44209',
  peach: '#FFF0E3',
  cream: '#FFF6E8',
} as const;

const BIB_META: Record<Goal, { distance: string; caption: string }> = {
  habit: { distance: 'Habit', caption: 'A running habit' },
  '5k': { distance: '5K', caption: 'My 5K' },
  '10k': { distance: '10K', caption: 'My 10K' },
  half_marathon: { distance: '21.1K', caption: 'My half marathon' },
  marathon: { distance: '42.2K', caption: 'My marathon' },
};

const FLAG_ROWS = [0, 1, 2] as const;
const FLAG_COLS = [0, 1, 2, 3] as const;

function CheckeredFlag() {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.flag}
    >
      {FLAG_ROWS.map((row) => (
        <View key={row} style={styles.flagRow}>
          {FLAG_COLS.map((col) => (
            <View key={col} style={[styles.flagCell, (row + col) % 2 === 0 && styles.flagCellFilled]} />
          ))}
        </View>
      ))}
    </View>
  );
}

export function RaceBib({ goal, subtitle }: { goal: Goal; subtitle?: string }) {
  const { height } = useWindowDimensions();
  const compact = height < 715;
  const meta = BIB_META[goal];
  const caption = subtitle?.trim() || meta.caption;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`TORTO race bib, ${meta.distance}. ${caption}`}
      style={[styles.bib, compact && { paddingTop: 10 }]}
    >
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.track}
      >
        <View style={[styles.ring, styles.ringOuter]} />
        <View style={[styles.ring, styles.ringMiddle]} />
        <View style={[styles.ring, styles.ringInner]} />
      </View>

      <View style={[styles.eyelet, styles.eyeletLeft]}>
        <View style={styles.eyeletHole} />
      </View>
      <View style={[styles.eyelet, styles.eyeletRight]}>
        <View style={styles.eyeletHole} />
      </View>

      <Text style={styles.brand} numberOfLines={1}>
        TORTO
      </Text>
      <Reveal replayKey={goal}>
      <Text
        style={[styles.distance, compact && { fontSize: 46, lineHeight: 50 }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {meta.distance}
      </Text>
      </Reveal>

      <View style={styles.divider}>
        <View style={[styles.notch, styles.notchLeft]} />
        <View style={[styles.notch, styles.notchRight]} />
      </View>

      <View style={styles.footer}>
        <CheckeredFlag />
        <Text style={styles.caption}>{caption}</Text>
        <CheckeredFlag />
      </View>
    </View>
  );
}

type GoalOption = { readonly value: Goal; readonly label: string };

const GRID_OPTIONS = [
  { value: '5k', label: '5K' },
  { value: '10k', label: '10K' },
  { value: 'half_marathon', label: 'Half marathon' },
  { value: 'marathon', label: 'Marathon' },
] as const;

const HABIT_OPTION = { value: 'habit', label: 'Build a running habit' } as const;

function GoalTile({
  option,
  selected,
  onSelect,
  wide = false,
}: {
  option: GoalOption;
  selected: boolean;
  onSelect: (goal: Goal) => void;
  wide?: boolean;
}) {
  return (
    <MotionPressable
      accessibilityRole="radio"
      accessibilityLabel={option.label}
      accessibilityState={{ checked: selected }}
      onPress={() => { if (!selected) haptic('selection'); onSelect(option.value); }}
      style={({ pressed }) => [
        styles.tile,
        wide ? styles.tileWide : styles.tileCell,
        selected && styles.tileActive,
        pressed && styles.tilePressed,
      ]}
    >
      <Text style={styles.tileLabel}>{option.label}</Text>
      <View style={[styles.radio, selected && styles.radioActive]}>
        {selected ? <View style={styles.tick} /> : null}
      </View>
    </MotionPressable>
  );
}

export function GoalGrid({ goal, onSelect }: { goal: Goal; onSelect: (goal: Goal) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Running goal" style={styles.grid}>
      <View style={styles.row}>
        {GRID_OPTIONS.slice(0, 2).map((option) => (
          <GoalTile key={option.value} option={option} selected={goal === option.value} onSelect={onSelect} />
        ))}
      </View>
      <View style={styles.row}>
        {GRID_OPTIONS.slice(2).map((option) => (
          <GoalTile key={option.value} option={option} selected={goal === option.value} onSelect={onSelect} />
        ))}
      </View>
      <GoalTile option={HABIT_OPTION} selected={goal === HABIT_OPTION.value} onSelect={onSelect} wide />
    </View>
  );
}

const styles = StyleSheet.create({
  bib: {
    width: '100%',
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#E8540E',
    backgroundImage: 'linear-gradient(115deg, #CC4005, #FF6725)',
    paddingTop: 20,
  },
  track: {
    position: 'absolute',
    top: -72,
    right: -168,
    width: 420,
    height: 260,
    transform: [{ rotate: '-16deg' }],
  },
  ring: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    borderRadius: 999,
  },
  ringOuter: { top: 5, left: 0, width: 420, height: 250 },
  ringMiddle: { top: 35, left: 42, width: 336, height: 190 },
  ringInner: { top: 65, left: 84, width: 252, height: 130 },
  eyelet: {
    position: 'absolute',
    top: 11,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#D9B98A',
    backgroundColor: '#FFEFD3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyeletLeft: { left: 15 },
  eyeletRight: { right: 15 },
  eyeletHole: {
    width: 4.5,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#8C3208',
  },
  brand: {
    color: C.cream,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '800',
    letterSpacing: 4.2,
    textAlign: 'center',
  },
  distance: {
    color: '#FFFFFF',
    fontSize: 60,
    lineHeight: 66,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: -2.6,
    textAlign: 'center',
    marginTop: 2,
  },
  divider: {
    height: 1,
    marginTop: 10,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,246,232,0.6)',
  },
  notch: {
    position: 'absolute',
    top: -6.5,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: C.page,
  },
  notchLeft: { left: -7 },
  notchRight: { right: -7 },
  footer: {
    minHeight: 34,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 18,
  },
  caption: {
    color: C.cream,
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.15,
    textAlign: 'center',
    flexShrink: 1,
  },
  flag: {
    width: 16,
    height: 12,
    borderRadius: 1,
    overflow: 'hidden',
  },
  flagRow: {
    flex: 1,
    flexDirection: 'row',
  },
  flagCell: {
    flex: 1,
    backgroundColor: 'rgba(255,246,232,0.25)',
  },
  flagCellFilled: {
    backgroundColor: C.cream,
  },
  grid: {
    width: '100%',
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  tile: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: C.panel,
    borderColor: C.line,
  },
  tileCell: {
    flex: 1,
  },
  tileWide: {
    width: '100%',
  },
  tileActive: {
    backgroundColor: C.peach,
    borderColor: C.active,
  },
  tilePressed: {
    opacity: 0.78,
  },
  tileLabel: {
    flex: 1,
    color: C.ink,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: C.muted,
    backgroundColor: C.panel,
    opacity: 0.55,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    borderColor: C.active,
    backgroundColor: C.active,
    opacity: 1,
  },
  tick: {
    width: 4.5,
    height: 8.5,
    marginTop: -1.5,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
  },
});
