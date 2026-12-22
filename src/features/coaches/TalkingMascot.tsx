import { useEffect, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText, Mark } from '../onboarding/JourneyKit';

import { VideoView, type VideoPlayer } from 'expo-video';
import { useMotionEnabled } from '@/design/Motion';
import type { CoachDefinition } from './mascotAssets';

export function TalkingMascot({
  coach,
  player,
  playing,
  selected,
  onPress,
}: {
  coach: CoachDefinition;
  player: VideoPlayer;
  playing: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const motion = useMotionEnabled();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Animated.spring(scale, {
      friction: 7,
      tension: 90,
      toValue: selected && motion ? 1.015 : 1,
      useNativeDriver: true,
    }).start();
  }, [motion, scale, selected]);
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
        <View style={styles.portrait} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <VideoView
            player={player}
            style={styles.frame}
            nativeControls={false}
            surfaceType="textureView"
            onFirstFrameRender={() => setReady(true)}
          />
          {(!motion || !playing || !ready) && (
            <Image accessible={false} source={coach.poster} fadeDuration={0} style={styles.frame} />
          )}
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
  frame: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  portrait: { aspectRatio: 3 / 4, alignSelf: 'stretch', borderRadius: 14, overflow: 'hidden', backgroundColor: '#FCCFB9' },
  label: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, flexWrap: 'wrap' },
  detail: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
});
