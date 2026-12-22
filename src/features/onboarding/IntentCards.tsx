import { MotionPressable } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Mark } from './JourneyKit';

type Value = 'finish' | 'improve_performance';

export function IntentCards({
  selected,
  habit,
  onSelect,
}: {
  selected: 'finish' | 'improve_performance' | 'unknown';
  habit: boolean;
  onSelect: (v: Value) => void;
}) {
  return (
    <View style={styles.group} accessibilityRole="radiogroup">
      <Card
        value="finish"
        selected={selected}
        onSelect={onSelect}
        art={<FinishFlag />}
        title={habit ? 'Finish my runs' : 'Cross the finish line'}
        detail={habit ? 'I want to keep showing up.' : 'I want to go the distance at my own pace.'}
      />
      <Card
        value="improve_performance"
        selected={selected}
        onSelect={onSelect}
        art={<Stopwatch />}
        title={habit ? 'Get faster' : 'Improve my time'}
        detail={habit ? 'I want to work on my pace.' : 'I want to work on speed and beat my time.'}
      />
    </View>
  );
}

function Card({
  value,
  selected,
  onSelect,
  art,
  title,
  detail,
}: {
  value: Value;
  selected: 'finish' | 'improve_performance' | 'unknown';
  onSelect: (v: Value) => void;
  art: ReactNode;
  title: string;
  detail: string;
}) {
  const checked = selected === value;
  return (
    <MotionPressable
      accessibilityRole="radio"
      accessibilityState={{ checked, selected: checked }}
      accessibilityLabel={title}
      accessibilityHint={detail}
      onPress={() => { if (!checked) haptic('selection'); onSelect(value); }}
      style={({ pressed }) => [styles.card, checked && styles.cardActive, pressed && styles.cardPressed]}
    >
      <View style={styles.top}>
        <View style={styles.art}>{art}</View>
        <Mark active={checked} />
      </View>
      <Text style={[styles.title, checked && styles.titleActive]}>{title}</Text>
      <Text style={styles.detail}>{detail}</Text>
    </MotionPressable>
  );
}

function FinishFlag() {
  const checker = [
    [1, 0, 1, 0],
    [0, 1, 0, 1],
    [1, 0, 1, 0],
  ];
  return (
    <View style={styles.flagBox} accessible={false}>
      <View style={styles.mast} />
      <View style={styles.flag}>
        {checker.map((row, r) => (
          <View key={r} style={styles.flagRow}>
            {row.map((cell, c) => (
              <View key={c} style={[styles.flagCell, cell === 1 && styles.flagCellOn]} />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.mastFoot} />
    </View>
  );
}

function Stopwatch() {
  return (
    <View style={styles.watchBox} accessible={false}>
      <View style={styles.crown} />
      <View style={styles.button} />
      <View style={styles.face}>
        <View style={[styles.tick, styles.tickTop]} />
        <View style={[styles.tick, styles.tickBottom]} />
        <View style={[styles.tick, styles.tickLeft]} />
        <View style={[styles.tick, styles.tickRight]} />
        <View style={styles.needle} />
        <View style={styles.pin} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 14 },
  card: {
    padding: 18,
    minHeight: 148,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E9E2D9',
    backgroundColor: '#FFFFFF',
    justifyContent: 'flex-start',
  },
  cardActive: { borderColor: '#C44209', backgroundColor: '#FFF0E3' },
  cardPressed: { opacity: 0.92 },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  art: { width: 56, height: 46, justifyContent: 'center' },
  title: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '700',
    letterSpacing: -0.3,
    color: '#211F1C',
  },
  titleActive: { color: '#C44209' },
  detail: {
    marginTop: 6,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '400',
    color: '#68615B',
    maxWidth: 400,
  },
  flagBox: { width: 56, height: 46 },
  mast: {
    position: 'absolute',
    left: 8,
    top: 2,
    width: 3,
    height: 42,
    borderRadius: 2,
    backgroundColor: '#C44209',
    transform: [{ rotate: '8deg' }],
  },
  mastFoot: {
    position: 'absolute',
    left: 2,
    bottom: 0,
    width: 14,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#211F1C',
    opacity: 0.55,
  },
  flag: {
    position: 'absolute',
    left: 12,
    top: 3,
    width: 44,
    height: 33,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C44209',
    transform: [{ rotate: '3deg' }],
  },
  flagRow: { flex: 1, flexDirection: 'row' },
  flagCell: { flex: 1, backgroundColor: '#FFFFFF' },
  flagCellOn: { backgroundColor: '#C44209' },
  watchBox: { width: 56, height: 46, alignItems: 'center', justifyContent: 'flex-end' },
  crown: {
    position: 'absolute',
    top: 2,
    width: 10,
    height: 6,
    borderRadius: 2,
    backgroundColor: '#C44209',
  },
  button: {
    position: 'absolute',
    top: 5,
    right: 12,
    width: 7,
    height: 9,
    borderRadius: 2,
    backgroundColor: '#211F1C',
    transform: [{ rotate: '32deg' }],
  },
  face: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: '#C44209',
    backgroundColor: '#FCF3E4',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tick: { position: 'absolute', backgroundColor: '#68615B', borderRadius: 1 },
  tickTop: { top: 3, width: 1.5, height: 5 },
  tickBottom: { bottom: 3, width: 1.5, height: 5 },
  tickLeft: { left: 3, height: 1.5, width: 5 },
  tickRight: { right: 3, height: 1.5, width: 5 },
  needle: {
    position: 'absolute',
    width: 2,
    height: 12,
    borderRadius: 1,
    backgroundColor: '#C44209',
    top: 5,
    transform: [{ rotate: '38deg' }],
    transformOrigin: 'bottom',
  },
  pin: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#211F1C' },
});
