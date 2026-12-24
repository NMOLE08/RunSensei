import { Reveal } from '@/design/Motion';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';

const INK = '#241F1B';
const MUTED = '#6B6057';
const ACCENT = '#B74108';
const HAIRLINE = '#EADFD2';

export function SummaryHero({ mode, date, distance, unit, coach, milestone, active, pace, paceUnit, elapsed, paused }: {
  mode: 'walk' | 'run'; date: string; distance: string; unit: string; coach: React.ReactNode;
  milestone: boolean; active: string; pace: string; paceUnit: string; elapsed: string; paused: string;
}) {
  const missing = distance === '—';
  return (
    <>
      <View style={[s.hero, { backgroundImage: 'linear-gradient(125deg, #FFF0DC, #FFD3AD)' }]}>
        <View pointerEvents="none" style={[s.oval, { width: 220, height: 118, right: -64, top: -18 }]} />
        <View pointerEvents="none" style={[s.oval, { width: 292, height: 164, right: -92, top: -44, opacity: 0.7 }]} />
        <View style={s.row}>
          <View style={s.left}>
            <Text style={s.kicker}>{mode === 'run' ? 'RUN SUMMARY' : 'WALK SUMMARY'}</Text>
            <Text style={s.date}>{date}</Text>
            {missing ? (
              <Text style={s.missing}>Distance unavailable</Text>
            ) : (
              <View style={s.distRow}>
                <Text style={s.dist} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.45}>{distance}</Text>
                <Text style={s.unit}>{unit}</Text>
              </View>
            )}
            {milestone ? <View style={s.badge}><Text style={s.badgeText}>First 5K complete</Text></View> : null}
          </View>
          {coach && <View pointerEvents="none" style={s.coach}>{coach}</View>}
        </View>
      </View>

      <Reveal delay={70} style={s.panel}>
        <View style={s.row}>
          <View style={s.col}>
            <Text style={s.label}>Active time</Text>
            <Text style={s.big} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{active}</Text>
          </View>
          <View style={s.col}>
            <Text style={s.label}>Average pace</Text>
            <Text style={s.big} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {pace}<Text style={s.unitSmall}> {paceUnit}</Text>
            </Text>
          </View>
        </View>
        <View style={s.divider} />
        <View style={s.row}>
          <View style={s.col}>
            <Text style={s.label}>Elapsed</Text>
            <Text style={s.small} adjustsFontSizeToFit numberOfLines={1}>{elapsed}</Text>
          </View>
          <View style={s.col}>
            <Text style={s.label}>Paused</Text>
            <Text style={s.small} adjustsFontSizeToFit numberOfLines={1}>{paused}</Text>
          </View>
        </View>
      </Reveal>
    </>
  );
}

const s = StyleSheet.create({
  hero: { borderRadius: 26, backgroundColor: '#FFF0DC', padding: 16, overflow: 'hidden' },
  oval: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,255,255,0.55)', borderRadius: 999 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  left: { flex: 1, minWidth: 0 },
  kicker: { color: ACCENT, fontSize: 12, fontWeight: '800', letterSpacing: 1.4 },
  date: { color: MUTED, fontSize: 13, marginTop: 4 },
  distRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 6 },
  dist: { color: INK, fontSize: 56, fontWeight: '800', fontVariant: ['tabular-nums'], flexShrink: 1 },
  unit: { color: ACCENT, fontSize: 20, fontWeight: '800', marginLeft: 6, marginBottom: 8 },
  missing: { color: MUTED, fontSize: 17, fontWeight: '600', marginTop: 10 },
  badge: { alignSelf: 'flex-start', backgroundColor: ACCENT, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 10 },
  badgeText: { color: '#FFF6EC', fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
  coach: { width: '38%', maxWidth: 148, height: 148, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  panel: { backgroundColor: '#FFFFFF', borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, borderColor: HAIRLINE, padding: 18 },
  col: { flex: 1, minWidth: 0 },
  label: { color: MUTED, fontSize: 12, fontWeight: '600', marginBottom: 4 },
  big: { color: INK, fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  unitSmall: { fontSize: 12, fontWeight: '600', color: MUTED },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: HAIRLINE, marginVertical: 14 },
  small: { color: INK, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
