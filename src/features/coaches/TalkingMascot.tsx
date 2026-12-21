import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText, Mark } from '../onboarding/JourneyKit';

import type { MascotMouthState } from '@/domain/mascotLipSync';
import type { CoachDefinition } from './mascotAssets';

export function TalkingMascot({
  coach,
  mouth,
  selected,
  onPress,
}: {
  coach: CoachDefinition;
  mouth: MascotMouthState;
  selected: boolean;
  onPress: () => void;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    Animated.spring(scale, {
      friction: 7,
      tension: 90,
      toValue: selected && !reduceMotion ? 1.015 : 1,
      useNativeDriver: true,
    }).start();
  }, [reduceMotion, scale, selected]);
  const moss = coach.id === 'moss';
  return (
    <Animated.View style={[styles.shell, { transform: [{ scale }] }]}>
      <Pressable
        accessibilityLabel={`${coach.name}, ${coach.title}`}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        onPress={onPress}
        style={[styles.card, selected && styles.selected]}
      >
        <View style={[styles.portrait, { aspectRatio: coach.frameAspectRatio }]}>
          <Image accessible={false} resizeMode="contain" source={coach.frames[mouth]} style={styles.frame} />
        </View>
        <View style={styles.label}>
          <AppText variant="section">{coach.name}</AppText>
          <Mark active={selected} />
        </View>
        <AppText style={styles.detail}>{moss ? 'Calm and direct' : 'Playful and bold'}</AppText>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, minWidth: 0, paddingHorizontal: 2 },
  card: {
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderColor: '#E9E2D9',
    borderRadius: 22,
    borderWidth: 1.5,
    gap: 5,
    padding: 10,
    paddingBottom: 14,
    flex: 1,
  },
  selected: { backgroundColor: '#FFF0E3', borderColor: '#C44209' },
  frame: { height: '100%', width: '100%' },
  portrait: { alignItems: 'center', alignSelf: 'stretch', justifyContent: 'center' },
  label: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, flexWrap: 'wrap' },
  detail: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
});
