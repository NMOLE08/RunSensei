import { MotionPressable } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

type Value = 'finish' | 'improve_performance';

export function IntentCards({
  selected,
  onSelect,
}: {
  selected: 'finish' | 'improve_performance' | 'unknown';
  onSelect: (v: Value) => void;
}) {
  return (
    <View style={styles.group} accessibilityRole="radiogroup">
      <Card
        value="finish"
        selected={selected}
        onSelect={onSelect}
        art={require('../../../assets/images/intent-finish.png')}
        title="Cross the finish line"
        detail="I want to go the distance at my own pace."
      />
      <Card
        value="improve_performance"
        selected={selected}
        onSelect={onSelect}
        art={require('../../../assets/images/intent-stopwatch.png')}
        title="Improve my time"
        detail="I want to work on speed and beat my time."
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
  art: ImageSourcePropType;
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
      <View style={styles.textBlock}>
        <Text style={[styles.title, checked && styles.titleActive]}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
      <Image source={art} accessible={false} resizeMode="contain" style={styles.art} />
    </MotionPressable>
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardActive: { borderColor: '#C44209', backgroundColor: '#FFF0E3' },
  cardPressed: { opacity: 0.92 },
  textBlock: { flex: 1, flexShrink: 1, minWidth: 0 },
  art: { width: '28%', maxWidth: 94, aspectRatio: 1 },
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
});
