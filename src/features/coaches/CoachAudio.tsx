import { MotionPressable } from '@/design/Motion';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';

const BARS = [
  12, 22, 34, 18, 28, 46, 38, 20, 14, 30, 52, 44, 26, 34, 16, 24, 40, 58, 48, 30, 18, 36, 56, 42, 28, 16, 24, 44, 34,
  20, 32, 50, 38, 22, 14, 10,
] as const;

export function CoachAudio({
  playing,
  progress,
  onReplay,
  onSkip,
  canSkip,
}: {
  playing: boolean;
  progress: number;
  onReplay: () => void;
  onSkip: () => void;
  canSkip: boolean;
}) {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const played = p * BARS.length;
  const fill = (i: number) => `${Math.min(1, Math.max(0, played - i)) * 100}%` as `${number}%`;
  return (
    <View style={styles.root}>
      <Text style={styles.label} accessibilityRole="header" accessibilityLiveRegion="polite">
        {playing ? 'Playing introduction' : 'Introduction'}
      </Text>
      <View
        style={styles.wave}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Introduction audio progress"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }}
        accessibilityState={{ busy: playing }}
      >
        {BARS.map((height, i) => (
          <View key={i} style={[styles.bar, { height: height * 0.65 }]}>
            <View style={[styles.fill, { width: fill(i) }]} />
          </View>
        ))}
      </View>
      <View style={styles.actions}>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Replay introduction"
          onPress={onReplay}
          style={({ pressed }) => [styles.replay, pressed && styles.pressed]}
        >
          <Text style={styles.replayText}>Replay</Text>
        </MotionPressable>
        {canSkip ? (
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel="Skip introduction"
            onPress={onSkip}
            style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
          >
            <Text style={styles.skipText}>Skip intro</Text>
          </MotionPressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%', maxWidth: 560, alignSelf: 'center', alignItems: 'flex-start' },
  label: { color: '#211F1C', fontWeight: '600', fontSize: 16, lineHeight: 21, letterSpacing: -0.45 },
  wave: {
    width: '100%',
    maxWidth: 520,
    height: 40,
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 3,
  },
  bar: { flex: 1, maxWidth: 7, borderRadius: 99, backgroundColor: '#FFF0E3', overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#C44209' },
  actions: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  replay: {
    minHeight: 44,
    paddingHorizontal: 24,
    borderRadius: 999,
    backgroundColor: '#FFF0E3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  replayText: { color: '#211F1C', fontSize: 15, fontWeight: '600', letterSpacing: 0.15 },
  skip: { minHeight: 44, paddingHorizontal: 12, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  skipText: { color: '#68615B', fontSize: 15, fontWeight: '500', letterSpacing: 0.1 },
  pressed: { opacity: 0.62 },
});
