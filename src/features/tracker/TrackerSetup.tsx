import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText } from '@/design/components';
import { trackerColors as c } from './trackerTheme';
import { TortoRouteMap } from './TortoRouteMap';

export function TrackerSetup({ mode, onModeChange, onStart, onBack, working, recovering, recoveryFailed, onRetry, error }: {
  mode: 'run' | 'walk'; onModeChange: (mode: 'run' | 'walk') => void; onStart: () => void;
  onBack: () => void; working: boolean; recovering: boolean; recoveryFailed: boolean;
  onRetry: () => void; error: string | null;
}) {
  const coach = useSelectedCoach();
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const disabled = working || recovering || recoveryFailed;
  const { width } = useWindowDimensions();
  const ringSize = Math.min(268, Math.max(160, width - 64));
  return <View style={styles.page}>
    <View style={styles.top}><AppText style={styles.eyebrow}>OUTDOOR · GPS</AppText><Pressable onPress={onBack} disabled={working} accessibilityRole="button" accessibilityLabel="Back" style={styles.back}><AppText style={styles.backText}>←</AppText></Pressable></View>
    <View style={styles.map}><TortoRouteMap showUserLocation style={StyleSheet.absoluteFill} /></View>
    <AppText style={styles.title}>{working ? 'Finding your\nsignal.' : recovering ? 'Checking your\nrecording.' : 'Your next\nstep starts here.'}</AppText>
    <View style={{ flexDirection: coach === 'jett' ? 'row-reverse' : 'row', alignItems: 'center', gap: 12 }}>{working && coach && <View pointerEvents="none" style={{ width: 64, height: 80 }}><CoachRiveAnimation coach={coach} kind="waiting" active={focused} /></View>}<AppText style={[styles.copy, { flex: 1 }]}>{working ? 'Keep this screen open while GPS gets ready. Your timer has not started yet.' : 'Choose a run or a walk. Your timer starts after a reliable GPS fix.'}</AppText></View>
    <View style={styles.modes}>{(['run', 'walk'] as const).map(value => <Pressable key={value} disabled={disabled} onPress={() => onModeChange(value)} accessibilityRole="radio" accessibilityState={{ selected: value === mode, disabled }} style={[styles.mode, mode === value && styles.modeSelected]}><AppText style={[styles.modeText, mode === value && styles.modeSelectedText]}>{value === 'run' ? 'Run' : 'Walk'}</AppText></Pressable>)}</View>
    <View style={[styles.ringWrap, { width: ringSize, height: ringSize }]}><View pointerEvents="none" style={styles.ring} /><View pointerEvents="none" style={styles.innerRing} /><Pressable accessibilityRole="button" accessibilityLabel={working ? 'Acquiring GPS' : `Find GPS and start ${mode}`} accessibilityState={{ disabled, busy: working || recovering }} disabled={disabled} onPress={onStart} style={({ pressed }) => [styles.start, pressed && styles.pressed, disabled && styles.disabled]}><AppText style={styles.startLabel}>{working ? 'GPS…' : recovering ? 'WAIT' : 'START'}</AppText><AppText style={styles.play}>{working || recovering ? '· · ·' : '▶'}</AppText></Pressable></View>
    <View style={styles.note}><AppText style={styles.noteTitle}>Ready when GPS is.</AppText><AppText style={styles.copy}>Allow precise location while using the app. Keep the workout notification on while recording.</AppText></View>
    {error && <View accessibilityRole="alert" style={styles.error}><AppText style={styles.errorText}>{error}</AppText>{recoveryFailed && <Pressable onPress={onRetry} accessibilityRole="button" style={styles.retry}><AppText style={styles.errorText}>Retry recording recovery →</AppText></Pressable>}</View>}
  </View>;
}

const styles = StyleSheet.create({
  map: { height: 220, borderRadius: 22, overflow: 'hidden', backgroundColor: c.surface },
  page: { gap: 20, paddingVertical: 8 }, top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: c.accent, fontSize: 11, letterSpacing: 2, fontWeight: '700' }, back: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: c.surface }, backText: { color: c.text, fontSize: 24 },
  title: { fontSize: 40, lineHeight: 44, fontWeight: '800', letterSpacing: -1.6, color: c.text }, copy: { color: c.muted, fontSize: 14, lineHeight: 21 },
  modes: { flexDirection: 'row', gap: 8 }, mode: { paddingHorizontal: 28, minHeight: 48, justifyContent: 'center', backgroundColor: c.surface, borderRadius: 24 }, modeSelected: { backgroundColor: c.accent }, modeText: { color: c.muted, fontWeight: '700' }, modeSelectedText: { color: c.background },
  ringWrap: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginVertical: 12 },
  ring: { position: 'absolute', inset: 0, borderRadius: 200, borderWidth: 7, borderColor: c.border, borderTopColor: c.accent, borderRightColor: c.accent, transform: [{ rotate: '-30deg' }] },
  innerRing: { position: 'absolute', inset: 20, borderRadius: 200, borderWidth: 1, borderColor: c.border }, start: { width: '66%', aspectRatio: 1, borderRadius: 200, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }, startLabel: { color: c.text, fontSize: 34, fontWeight: '800', letterSpacing: -1 }, play: { color: c.accent, fontSize: 27, marginTop: 6 }, pressed: { opacity: 0.75 }, disabled: { opacity: 0.5 },
  note: { backgroundColor: c.surface, borderRadius: 22, padding: 20, gap: 7 }, noteTitle: { color: c.text, fontWeight: '700', fontSize: 16 }, error: { backgroundColor: c.surfaceRaised, borderRadius: 18, padding: 16, gap: 8 }, errorText: { color: c.danger, fontSize: 14, lineHeight: 21 }, retry: { minHeight: 48, justifyContent: 'center' },
});
