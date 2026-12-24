import { MotionPressable } from '@/design/Motion';
import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';

export function ActivityTile({
  title, date, distance, unit, time, pace, paceUnit, route, note,
  onOpen, onDelete, deleting, busy,
}: {
  title: string; date: string; distance: string; unit: string; time: string;
  pace: string; paceUnit: string; route: React.ReactNode; note?: string;
  onOpen: () => void; onDelete: () => void; deleting: boolean; busy: boolean;
}) {
  const menuDisabled = busy || deleting;
  return (
    <View style={styles.wrap}>
      <MotionPressable
        onPress={onOpen}
        accessibilityRole='button'
        accessibilityLabel={`${title}, ${date}, ${distance} ${unit}, ${time} active time, ${pace} ${paceUnit}${note ? ', ' + note : ''}`}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      >
        <View style={styles.header}>
          <Text style={styles.title}>{deleting ? 'Deleting…' : title}</Text>
          <Text style={styles.date}>{date}</Text>
        </View>
        <View style={styles.main}>
          <View style={styles.left}>
            <View style={styles.distanceRow}>
              <Text adjustsFontSizeToFit numberOfLines={1} style={styles.distance}>{distance}</Text>
              <Text style={styles.unit}>{unit}</Text>
            </View>
            <View style={styles.metrics}>
              <View style={styles.metric}>
                <Text style={styles.value}>{time}</Text>
                <Text style={styles.label}>Active time</Text>
              </View>
              <View style={styles.metric}>
                <Text style={styles.value}>{pace}</Text>
                <Text style={styles.label}>{paceUnit}</Text>
              </View>
            </View>
          </View>
          {route}
        </View>
        {note ? <Text style={styles.note}>{note}</Text> : null}
      </MotionPressable>
      <MotionPressable
        onPress={onDelete}
        disabled={menuDisabled}
        accessibilityRole='button'
        accessibilityLabel={`Delete ${title} from ${date}`}
        accessibilityState={{ disabled: menuDisabled }}
        style={({ pressed }) => [
          styles.menu,
          menuDisabled && styles.menuDisabled,
          pressed && !menuDisabled && styles.menuPressed,
        ]}
      >
        <View style={styles.dots}>
          <View style={styles.dot} />
          <View style={styles.dot} />
          <View style={styles.dot} />
        </View>
      </MotionPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', position: 'relative' },
  card: { width: '100%', backgroundColor: '#FFFFFF', borderRadius: 22, borderWidth: 1, borderColor: '#EEE8E0', padding: 18, paddingTop: 17, shadowColor: '#5C4A3A', shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  pressed: { opacity: 0.97 },
  header: { paddingRight: 50 },
  title: { fontSize: 11, lineHeight: 14, fontWeight: '800', letterSpacing: 1.2, color: '#A64B2A', textTransform: 'uppercase' },
  date: { marginTop: 4, fontSize: 12, lineHeight: 16, fontWeight: '500', color: '#71685F' },
  main: { marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', columnGap: 12, rowGap: 12 },
  left: { flex: 1, minWidth: 136 },
  distanceRow: { flexDirection: 'row', alignItems: 'baseline' },
  distance: { flexShrink: 1, fontSize: 34, lineHeight: 38, fontWeight: '700', letterSpacing: -1.2, color: '#231F1B', fontVariant: ['tabular-nums'] },
  unit: { marginLeft: 5, fontSize: 13, lineHeight: 18, fontWeight: '700', color: '#A64B2A' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 8, marginTop: 8 },
  metric: { flexShrink: 1, minWidth: 58 },
  value: { fontSize: 16, lineHeight: 20, fontWeight: '700', color: '#231F1B', fontVariant: ['tabular-nums'] },
  label: { marginTop: 2, fontSize: 11, lineHeight: 14, fontWeight: '500', color: '#71685F' },
  note: { marginTop: 14, fontSize: 13, lineHeight: 19, color: '#6F665D' },
  menu: { position: 'absolute', top: 6, right: 6, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  menuPressed: { backgroundColor: '#F6F0E8' },
  menuDisabled: { opacity: 0.4 },
  dots: { flexDirection: 'row', alignItems: 'center', columnGap: 3 },
  dot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: '#6F665D' },
});
