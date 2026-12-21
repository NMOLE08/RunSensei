import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

type Props = {
  time: string;
  distance: string;
  unit: string;
  pace: string;
  splitPace: string;
  paceUnit: string;
  expanded: boolean;
  timerOnly: boolean;
  progress: { km: number; meters: number } | null;
  splits: React.ReactNode;
};

const INK = '#221F1C';
const ORANGE = '#FF5B0A';
const PEACH = '#FFE3D4';

export function WorkoutFace(p: Props) {
  const {
    time,
    distance,
    unit,
    pace,
    splitPace,
    paceUnit,
    expanded,
    timerOnly,
    progress,
    splits,
  } = p;
  const { height } = useWindowDimensions();
  const short = height < 740;

  if (timerOnly) {
    return (
      <View style={s.root}>
        <Text style={s.activeLabel}>Active time</Text>
        <Text
          style={[s.bigTime, short && s.bigTimeShort]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.45}
        >
          {time}
        </Text>
      </View>
    );
  }

  const timerSize = expanded ? (short ? 40 : 48) : short ? 29 : 34;
  const distanceSize = expanded ? (short ? 82 : 100) : short ? 68 : 88;
  const pct = progress ? Math.min(1, Math.max(0, progress.meters / 1000)) : 0;
  const meters = progress ? Math.round(Math.min(1000, Math.max(0, progress.meters))) : 0;
  const metersText = meters === 1000 ? '1,000' : `${meters}`;
  const fillWidth = `${pct * 100}%` as `${number}%`;

  return (
    <View style={s.root}>
      <Text
        style={[s.timer, { fontSize: timerSize, lineHeight: timerSize * 1.1 }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
      >
        {time}
      </Text>

      <View style={s.distanceRow}>
        <Text
          style={[s.distance, { fontSize: distanceSize, lineHeight: distanceSize * 1.09 }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.4}
        >
          {distance}
        </Text>
        <Text style={s.unit}>{unit}</Text>
      </View>

      {progress && !expanded && (
        <View style={s.progress} accessible accessibilityRole="progressbar" accessibilityLabel={`Kilometre ${progress.km}`} accessibilityValue={{ min: 0, max: 1000, now: meters, text: `${meters} of 1,000 metres` }}>
          <View style={s.track}>
            <View style={[s.fill, { width: fillWidth }]} />
          </View>
          <View style={s.progressLabels}>
            <Text style={s.progressLabel}>Kilometre {progress.km}</Text>
            <Text style={s.progressLabel}>{metersText} / 1,000 m</Text>
          </View>
        </View>
      )}

      <View style={s.tiles}>
        <View style={s.tile}>
          <Text style={s.caption}>Avg. pace</Text>
          <Text
            style={s.tileValue}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.45}
          >
            {pace}
          </Text>
          <Text style={s.paceUnit}>{paceUnit}</Text>
        </View>

        <View style={s.tile}>
          <Text style={s.caption}>Split pace</Text>
          <Text
            style={s.tileValue}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.45}
          >
            {splitPace}
          </Text>
          <Text style={s.paceUnit}>{paceUnit}</Text>
        </View>
      </View>

      {expanded && <View style={s.splits}>{splits}</View>}
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    width: '100%', maxWidth: 560, alignSelf: 'center',
    alignItems: 'center', justifyContent: 'center',
  },
  timer: {
    width: '100%', color: INK, fontWeight: '600',
    fontVariant: ['tabular-nums'], letterSpacing: -0.6, textAlign: 'center',
  },
  distanceRow: {
    width: '100%', flexDirection: 'row', alignItems: 'baseline',
    justifyContent: 'center', marginTop: 2,
  },
  distance: {
    flexShrink: 1, color: INK, fontWeight: '700', textAlign: 'center',
    fontVariant: ['tabular-nums'], letterSpacing: -4,
  },
  unit: {
    color: '#C5420B', fontSize: 24, lineHeight: 28,
    fontWeight: '600', marginLeft: 6,
  },
  progress: { width: '100%', marginTop: 16 },
  track: { height: 8, borderRadius: 4, backgroundColor: PEACH, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: ORANGE },
  progressLabels: { flexWrap: 'wrap', flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  progressLabel: {
    color: '#655F59', fontSize: 13,
    fontWeight: '600', fontVariant: ['tabular-nums'],
  },
  tiles: { width: '100%', flexDirection: 'row', gap: 12, marginTop: 18 },
  tile: {
    flex: 1, alignItems: 'center', borderRadius: 20,
    paddingVertical: 12, paddingHorizontal: 10,
    backgroundColor: 'rgba(255,255,255,0.78)', borderColor: '#FFFFFF', borderWidth: 1, boxShadow: '0 5px 20px rgba(67,45,18,0.05)',
  },
  caption: {
    color: '#655F59', fontSize: 14,
    fontWeight: '600', letterSpacing: 0.3, marginBottom: 4,
  },
  tileValue: {
    width: '100%', color: INK, fontSize: 34, lineHeight: 38,
    fontWeight: '700', fontVariant: ['tabular-nums'],
    letterSpacing: -1, textAlign: 'center',
  },
  paceUnit: { color: '#655F59', fontSize: 14, fontWeight: '500', marginTop: 2 },
  splits: { width: '100%', marginTop: 24 },
  activeLabel: {
    color: '#655F59', fontSize: 13,
    fontWeight: '600', letterSpacing: 0.8, marginBottom: 6,
  },
  bigTime: {
    width: '100%', color: INK, fontSize: 76, lineHeight: 82,
    fontWeight: '600', fontVariant: ['tabular-nums'],
    letterSpacing: -2, textAlign: 'center',
  },
  bigTimeShort: { fontSize: 60, lineHeight: 66 },
});
