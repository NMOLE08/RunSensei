import { MotionPressable } from '@/design/Motion';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';

type Props = {
  name: string; initials: string; memberSince: string; stats: { value: string; label: string }[];
  onTraining: () => void; onHistory: () => void; icon: React.ReactNode;
};

export function RunnerPass({ name, initials, memberSince, stats, onTraining, onHistory, icon }: Props) {
  const summary = stats.map((stat) => `${stat.label}: ${stat.value}`).join(', ');
  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        <View style={styles.pass}>
          <View pointerEvents="none" style={[styles.track, styles.trackOuter]} />
          <View pointerEvents="none" style={[styles.track, styles.trackMid]} />
          <View pointerEvents="none" style={[styles.track, styles.trackInner]} />
          <View style={styles.identity}>
            <View style={styles.avatar}>
              <Text style={styles.initials} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.4}>{initials}</Text>
            </View>
            <View style={styles.who}>
              <Text style={styles.brand} maxFontSizeMultiplier={1.5}>TORTO</Text>
              <Text style={styles.name}>{name}</Text>
              <Text style={styles.since}>{memberSince}</Text>
            </View>
          </View>
          {stats.length > 0 && (
            <>
              <View style={styles.divider} />
              <MotionPressable
                accessible accessibilityRole="button"
                accessibilityLabel={`Training history. ${summary}`}
                accessibilityHint="Opens your training history"
                onPress={onHistory}
                style={({ pressed }) => [styles.stats, pressed && styles.statsPressed]}
              >
                {stats.map((stat, index) => (
                  <View key={`${stat.label}-${index}`} style={styles.stat}>
                    {index > 0 && <View pointerEvents="none" style={styles.statRule} />}
                    <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.5}>{stat.value}</Text>
                    <Text style={styles.statLabel}>{stat.label}</Text>
                  </View>
                ))}
              </MotionPressable>
            </>
          )}
        </View>
      </View>
      <MotionPressable
        accessible accessibilityRole="button"
        accessibilityLabel="Training profile. Experience, goals and schedule"
        accessibilityHint="Opens your training profile"
        onPress={onTraining}
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      >
        <View style={styles.iconTile}>{icon}</View>
        <View style={styles.copy}>
          <Text style={styles.rowTitle}>Training profile</Text>
          <Text style={styles.rowSub}>Experience, goals and schedule</Text>
        </View>
        <View pointerEvents="none" style={styles.chevron} />
      </MotionPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: '#FCFAF6' },
  hero: { borderRadius: 26, backgroundColor: '#FFF0DC', shadowColor: '#8C4A22', shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  pass: { position: 'relative', overflow: 'hidden', borderRadius: 26, padding: 20, backgroundColor: '#FFF0DC', backgroundImage: 'linear-gradient(130deg, #FFF0DC, #FFD2AC)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.72)' },
  track: { position: 'absolute', borderRadius: 999, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)', transform: [{ rotate: '-26deg' }] },
  trackOuter: { width: 300, height: 168, top: -52, right: -80, borderColor: 'rgba(255,255,255,0.42)' },
  trackMid: { width: 224, height: 122, top: -29, right: -42, borderColor: 'rgba(255,255,255,0.55)' },
  trackInner: { width: 148, height: 78, top: -7, right: -4, borderColor: 'rgba(255,255,255,0.7)' },
  identity: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 68, height: 68, borderRadius: 34, flexShrink: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#A8481F', borderWidth: 3, borderColor: '#FFF4E4', shadowColor: '#6B2C0E', shadowOpacity: 0.22, shadowRadius: 7, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  initials: { color: '#FFFFFF', fontSize: 23, lineHeight: 28, fontWeight: '800', letterSpacing: 0.6 },
  who: { flex: 1, minWidth: 0, marginLeft: 14 },
  brand: { color: '#A8481F', fontSize: 11, lineHeight: 14, fontWeight: '800', letterSpacing: 2.4, marginBottom: 2 },
  name: { color: '#201A16', fontSize: 24, lineHeight: 29, fontWeight: '800', letterSpacing: -0.3, marginBottom: 2 },
  since: { color: '#694934', fontSize: 13, lineHeight: 18, fontWeight: '500' },
  divider: { height: 1, marginTop: 16, backgroundColor: 'rgba(134,78,40,0.16)' },
  stats: { flexDirection: 'row', alignItems: 'stretch', paddingTop: 12, paddingBottom: 2, borderRadius: 12 },
  statsPressed: { backgroundColor: 'rgba(255,255,255,0.34)' },
  stat: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  statRule: { position: 'absolute', left: 0, top: 4, bottom: 4, width: 1, backgroundColor: 'rgba(134,78,40,0.22)' },
  value: { color: '#211A15', fontSize: 21, lineHeight: 26, fontWeight: '800', fontVariant: ['tabular-nums'], textAlign: 'center' },
  statLabel: { color: '#765F50', fontSize: 12, lineHeight: 16, fontWeight: '600', marginTop: 3, textAlign: 'center' },
  row: { marginTop: 14, width: '100%', flexDirection: 'row', alignItems: 'center', borderRadius: 21, borderWidth: 1, borderColor: '#EDE1D5', backgroundColor: '#FFFFFF', paddingVertical: 14, paddingHorizontal: 14, shadowColor: '#5C3B25', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  rowPressed: { backgroundColor: '#FAF4EE', borderColor: '#E8D9CA' },
  iconTile: { width: 44, height: 44, borderRadius: 14, flexShrink: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFE9D5', overflow: 'hidden' },
  copy: { flex: 1, minWidth: 0, marginHorizontal: 12 },
  rowTitle: { color: '#211A15', fontSize: 16, lineHeight: 21, fontWeight: '700', marginBottom: 2 },
  rowSub: { color: '#694934', fontSize: 13, lineHeight: 18, fontWeight: '500' },
  chevron: { width: 10, height: 10, flexShrink: 0, marginLeft: 2, marginRight: 5, borderTopWidth: 2, borderRightWidth: 2, borderColor: '#C96028', transform: [{ rotate: '45deg' }] },
});
