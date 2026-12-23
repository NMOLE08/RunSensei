import { MotionPressable } from '@/design/Motion';
import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '@/design/Text';

export type WorkoutHeaderProps = {
  title: string; status: string; quality: string;
  paused: boolean; expanded: boolean; timerOnly: boolean;
  onToggle: () => void;
};

const OCHRE = '#B07D2B';
const MUTED = '#655F59';

export const WorkoutHeader: React.FC<WorkoutHeaderProps> = ({ title, status, quality, paused, expanded, timerOnly, onToggle }) => {
  const seg = (label: string, active: boolean, a11y: string) => (
    <MotionPressable accessibilityRole="button" accessibilityLabel={a11y} accessibilityState={{ selected: active }} onPress={active ? undefined : onToggle} style={[s.segment, active && s.segmentActive]}>
      <Text maxFontSizeMultiplier={1.4} style={[s.segmentText, active && s.segmentTextActive]} numberOfLines={1}>{label}</Text>
    </MotionPressable>
  );
  return (
    <View style={s.header}>
      <View style={s.topRow}>
        <Text style={s.title} adjustsFontSizeToFit numberOfLines={1}>{title}</Text>
        {!timerOnly && <View style={s.segmented}>
          {seg('Map', !expanded, 'Show workout map')}
          {seg('Stats', expanded, 'Show full-screen workout stats')}
        </View>}
      </View>
      <View style={s.metaRow}>
        <View style={s.statusGroup}>
          <View style={[s.dot, paused && s.dotPaused]} />
          <Text style={s.status} accessibilityLiveRegion="polite">{status}</Text>
        </View>
        <Text style={s.quality}>{quality}</Text>
      </View>
    </View>
  );
};

export type WorkoutActionsProps = {
  primary: 'pause' | 'resume' | null; primaryLabel: string;
  showFinish: boolean; finishLabel: string;
  showDiscard: boolean; busy: boolean;
  onPause: () => void; onResume: () => void;
  onFinish: () => void; onDiscard: () => void;
};

export const WorkoutActions: React.FC<WorkoutActionsProps> = (props) => {
  const { primary, primaryLabel, showFinish, finishLabel, showDiscard, busy, onPause, onResume, onFinish, onDiscard } = props;
  const { width, height } = useWindowDimensions();
  const minHeight = width > height ? 48 : 60;
  const primaryPress = primary === 'pause' ? onPause : onResume;
  return (
    <View style={s.actions}>
      <View style={s.row}>
        {primary !== null && (
          <MotionPressable accessibilityRole="button" accessibilityLabel={primary === 'pause' ? 'Pause workout' : 'Resume workout'} accessibilityState={{ disabled: busy }} disabled={busy} onPress={primaryPress} style={({ pressed }) => [pressed && s.pressed, s.pill, s.primary, { minHeight }, busy && s.disabled]}>
            {primary === 'pause' && <View style={s.bars}><View style={s.bar} /><View style={s.bar} /></View>}
            <Text style={s.pillText} adjustsFontSizeToFit numberOfLines={1}>{primaryLabel}</Text>
          </MotionPressable>
        )}
        {showFinish && (
          <MotionPressable accessibilityRole="button" accessibilityLabel="Finish workout" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onFinish} style={({ pressed }) => [pressed && s.pressed, s.pill, s.finish, { minHeight }, busy && s.disabled]}>
            <Text style={s.pillText} adjustsFontSizeToFit numberOfLines={1}>{finishLabel}</Text>
          </MotionPressable>
        )}
      </View>
      {showDiscard && (
        <MotionPressable accessibilityRole="button" accessibilityLabel="Discard recording" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onDiscard} style={({ pressed }) => [pressed && s.pressed, s.discard, busy && s.disabled]}>
          <Text style={s.discardText}>Discard recording</Text>
        </MotionPressable>
      )}
    </View>
  );
};

const s = StyleSheet.create({
  header: { gap: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { color: '#221F1C', letterSpacing: -0.8, flex: 1, flexShrink: 1, fontSize: 24, fontWeight: 'bold', lineHeight: 30 },
  segmented: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EEEAE3', borderRadius: 999, padding: 2 },
  segment: { minHeight: 44, minWidth: 64, paddingHorizontal: 12, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: '#FFFFFF', boxShadow: '0 1px 4px rgba(34,31,28,0.12)' },
  segmentText: { fontSize: 14, fontWeight: '600', color: '#65615E' },
  segmentTextActive: { color: '#BF400B' },
  metaRow: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusGroup: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#C5420B' },
  dotPaused: { backgroundColor: OCHRE },
  status: { color: '#221F1C', flexShrink: 1, fontSize: 13, fontWeight: '600' },
  quality: { flexShrink: 1, marginLeft: 'auto', fontSize: 13, color: MUTED },
  actions: { gap: 8 },
  row: { flexDirection: 'row', gap: 12 },
  pill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, borderRadius: 999 },
  primary: { backgroundColor: '#C5420B' },
  finish: { backgroundColor: '#221F1C' },
  pillText: { color: '#FFFFFF', fontSize: 19, fontWeight: '600', flexShrink: 1 },
  bars: { flexDirection: 'row', gap: 3 },
  bar: { width: 4, height: 14, borderRadius: 1, backgroundColor: '#FFFFFF' },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.5 },
  discard: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  discardText: { fontSize: 15, fontWeight: '600', color: '#C0392B' },
});
