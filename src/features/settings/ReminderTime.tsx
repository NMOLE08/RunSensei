import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';
import DateTimePicker from '@react-native-community/datetimepicker';

const parse = (v: string) => {
  const [h, m] = v.split(':').map(Number), d = new Date();
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
};
const format = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function ReminderTime({ time, disabled, onSave }: { time: string; disabled: boolean; onSave: (value: string) => void }) {
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState(() => parse(time));
  const openPicker = () => {
    if (disabled) return;
    setDraft(parse(time));
    setOpen(true);
  };
  const save = () => { onSave(format(draft)); setOpen(false); };
  return (
    <View style={s.group}>
      <View style={s.row}>
        <View style={s.copy}>
          <Text style={s.title}>Reminder time</Text>
          <Text style={s.sub}>Uses your training time zone.</Text>
        </View>
        <Pressable disabled={disabled} focusable={!disabled} onPress={openPicker}
          accessibilityRole="button" accessibilityLabel={`Reminder time, ${time}`}
          accessibilityHint="Opens the time picker" accessibilityState={{ disabled, expanded: open }}
          style={({ pressed }) => [s.pill, pressed && s.pressed, disabled && s.disabled]}>
          <Text style={s.time}>{time}</Text>
        </Pressable>
      </View>
      {open && Platform.OS === 'android' && (
        <DateTimePicker value={draft} mode="time" display="spinner" is24Hour
          onChange={(event, date) => {
            setOpen(false);
            if (event.type === 'set' && date) onSave(format(date));
          }} />
      )}
      {open && Platform.OS === 'ios' && (
        <View style={s.picker}>
          <DateTimePicker value={draft} mode="time" display="spinner" locale="en_GB"
            themeVariant="light" accentColor="#C2410C"
            onChange={(_, date) => date && setDraft(date)} />
          <View style={s.actions}>
            <Pressable onPress={() => setOpen(false)} accessibilityRole="button" style={s.action}>
              <Text style={s.cancel}>Cancel</Text>
            </Pressable>
            <Pressable onPress={save} accessibilityRole="button" style={s.action}>
              <Text style={s.save}>Save</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  group: { backgroundColor: '#FFFFFF', borderRadius: 16 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  copy: { flex: 1, minWidth: 0, marginRight: 12 },
  title: { color: '#1C1917', fontSize: 16, fontWeight: '500' },
  sub: { color: '#6B625A', fontSize: 13, marginTop: 2 },
  pill: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#FFE4D1', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  time: { color: '#C2410C', fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.7 }, disabled: { opacity: 0.5 },
  picker: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E7E5E4' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', paddingHorizontal: 8, paddingBottom: 8 },
  action: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  cancel: { color: '#6B625A', fontSize: 16, fontWeight: '500' },
  save: { color: '#C2410C', fontSize: 16, fontWeight: '600' },
});
