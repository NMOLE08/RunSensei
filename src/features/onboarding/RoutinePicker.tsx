import { MotionPressable } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '@/design/Text';

type Value = 0 | 1 | 2 | 3 | 4 | '5_plus' | 'variable';
type KeyProps = {
  value: Value;
  label: string;
  selected: Value | 'unknown';
  onSelect: (v: Value) => void;
  wrap?: boolean;
  wide?: boolean;
  children: string;
};

const KEYS = [
  [0, '0', '0 days'],
  [1, '1', '1 day'],
  [2, '2', '2 days'],
  [3, '3', '3 days'],
  [4, '4', '4 days'],
  ['5_plus', '5+', '5+ days'],
] as const;

function Key({ value, label, selected, onSelect, wrap, wide, children }: KeyProps) {
  const active = selected === value;
  return (
    <MotionPressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: active }}
      onPress={() => { if (!active) haptic('selection'); onSelect(value); }}
      style={({ pressed }) => [
        styles.key,
        wrap && styles.keyWrap,
        wide && styles.wide,
        active && styles.active,
        pressed && !active && styles.pressed,
      ]}
    >
      <Text style={[styles.keyText, wide && styles.variableText, active && styles.activeText]}>{children}</Text>
    </MotionPressable>
  );
}

export function RoutinePicker({ selected, onSelect }: { selected: Value | 'unknown'; onSelect: (v: Value) => void }) {
  const { width, fontScale } = useWindowDimensions();
  const wrap = width < 360 || fontScale > 1.2;
  const load = typeof selected === 'number' ? selected : selected === '5_plus' ? 5 : 0;

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.label}>
          Days per week
        </Text>
        <View style={styles.week}>
          {[0, 1, 2, 3, 4, 5, 6].map((day) => (
            <View key={day} style={[styles.tick, day < load && styles.tickOn]} />
          ))}
        </View>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Days per week" style={styles.row}>
        {KEYS.map(([value, text, label]) => (
          <Key key={text} value={value} label={label} wrap={wrap} selected={selected} onSelect={onSelect}>
            {text}
          </Key>
        ))}
        <Key wide value="variable" label="It varies week to week" selected={selected} onSelect={onSelect}>
          It varies week to week
        </Key>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 6, backgroundColor: '#FCFAF6' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  label: { flexShrink: 1, color: '#211F1C', fontSize: 16, fontWeight: '600', letterSpacing: -0.15, lineHeight: 22 },
  week: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tick: {
    width: 5,
    height: 13,
    borderRadius: 2.5,
    borderWidth: 1,
    borderColor: '#E9E2D9',
    backgroundColor: '#FFF0E3',
  },
  tickOn: { borderColor: '#C44209', backgroundColor: '#C44209' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  key: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 44,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: '#E9E2D9',
    backgroundColor: '#FFFFFF',
    shadowColor: '#211F1C',
    shadowOpacity: 0.06,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  keyWrap: { flexBasis: '31%' },
  wide: { flexBasis: '100%' },
  active: { backgroundColor: '#C44209', borderColor: '#C44209', shadowOpacity: 0, elevation: 0 },
  pressed: { backgroundColor: '#FFF0E3', borderColor: '#C44209' },
  keyText: { color: '#211F1C', fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'], textAlign: 'center' },
  variableText: { color: '#68615B' },
  activeText: { color: '#FFFFFF' },
});
