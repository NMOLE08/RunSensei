import { MotionPressable } from '@/design/Motion';
import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, TextInput } from '@/design/Text';

export type Details = { name: string; email: string; phone: string; dob: string };

const rows: { key: keyof Details; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'dob', label: 'Date of birth' },
];

export function PersonalDetails({ details, editing, busy, onChange, onCalendar, onEdit, onCancel, onSave, message, error }: { details: Details; editing: boolean; busy: boolean; onChange: (key: keyof Details, value: string) => void; onCalendar: () => void; onEdit: () => void; onCancel: () => void; onSave: () => void; message: string; error: boolean }) {
  const [focused, setFocused] = useState<keyof Details | null>(null);
  const inputProps = (key: keyof Details) => ({
    editable: !busy,
    selectionColor: '#B74108',
    underlineColorAndroid: 'transparent',
    accessibilityLabel: key === 'dob' ? 'Date of birth, YYYY-MM-DD' : key === 'name' ? 'Name' : 'Phone',
    style: [s.input, focused === key && s.inputFocused],
    onFocus: () => setFocused(key),
    onBlur: () => setFocused(null),
  });

  return (
    <View>
      <View style={s.header}>
        <Text style={s.title} accessibilityRole="header">Personal details</Text>
        <MotionPressable
          onPress={editing ? onCancel : onEdit}
          disabled={busy}
          hitSlop={8}
          style={s.pill}
          accessibilityRole="button"
          accessibilityLabel={editing ? 'Cancel editing' : 'Edit personal details'}
          accessibilityState={{ disabled: busy }}
        >
          <Text style={s.pillText}>{editing ? 'Cancel' : 'Edit'}</Text>
        </MotionPressable>
      </View>

      <View style={s.panel}>
        {editing ? (
          <>
            <View style={s.field}>
              <Text style={s.fieldLabel}>Name</Text>
              <TextInput
                {...inputProps('name')}
                value={details.name}
                onChangeText={v => onChange('name', v)}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
              />
            </View>
            <View style={s.sep} />
            <View style={s.field}>
              <Text style={s.fieldLabel}>Sign-in email</Text>
              <Text style={s.readonly} accessibilityLabel={`Sign-in email, read only: ${details.email || 'Not set'}`}>
                {details.email || 'Not set'}
              </Text>
            </View>
            <View style={s.sep} />
            <View style={s.field}>
              <Text style={s.fieldLabel}>Phone</Text>
              <TextInput
                {...inputProps('phone')}
                value={details.phone}
                onChangeText={v => onChange('phone', v)}
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
              />
            </View>
            <View style={s.sep} />
            <View style={s.field}>
              <Text style={s.fieldLabel}>Date of birth</Text>
              <View style={s.dobRow}>
                <TextInput
                  {...inputProps('dob')}
                  value={details.dob}
                  onChangeText={v => onChange('dob', v)}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#796C64"
                  keyboardType="number-pad"
                  autoComplete="birthdate-full"
                  style={[s.input, s.dobInput, focused === 'dob' && s.inputFocused]}
                />
                <MotionPressable
                  onPress={onCalendar}
                  disabled={busy}
                  hitSlop={4}
                  style={s.choose}
                  accessibilityRole="button"
                  accessibilityLabel="Choose date of birth from calendar"
                  accessibilityState={{ disabled: busy }}
                >
                  <Text style={s.chooseText}>Choose</Text>
                </MotionPressable>
              </View>
            </View>
          </>
        ) : (
          rows.map(({ key, label }, i) => (
            <View key={key}>
              {i > 0 && <View style={s.sep} />}
              <View style={s.row} accessible accessibilityLabel={`${label}: ${details[key] || 'Not set'}`}>
                <Text style={s.rowLabel}>{label}</Text>
                <Text style={[s.rowValue, (key === 'email' || !details[key]) && s.muted]}>
                  {details[key] || 'Not set'}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>

      {!!message && (
        <Text style={[s.message, error ? s.failure : s.success]} accessibilityLiveRegion="polite">
          {message}
        </Text>
      )}

      {editing && (
        <MotionPressable
          onPress={onSave}
          disabled={busy}
          style={[s.save, busy && s.saveBusy]}
          accessibilityRole="button"
          accessibilityLabel="Save changes"
          accessibilityState={{ disabled: busy }}
        >
          <Text style={s.saveText}>{busy ? 'Saving…' : 'Save changes'}</Text>
        </MotionPressable>
      )}

      <Text style={s.footnote}>Your phone number and date of birth stay on this device.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { flexShrink: 1, fontSize: 21, fontWeight: '700', color: '#241F1B', letterSpacing: -0.3 },
  pill: { minHeight: 44, minWidth: 64, paddingHorizontal: 14, borderRadius: 22, backgroundColor: '#F6E1D3', alignItems: 'center', justifyContent: 'center' },
  pillText: { fontSize: 14, fontWeight: '600', color: '#B74108' },
  panel: { backgroundColor: '#FFFFFF', borderRadius: 22, borderWidth: 1, borderColor: '#EDE4DA', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, paddingHorizontal: 16, paddingVertical: 14 },
  rowLabel: { maxWidth: '44%', flexShrink: 1, fontSize: 15, color: '#241F1B' },
  rowValue: { flex: 1, fontSize: 15, color: '#241F1B', textAlign: 'right', flexShrink: 1 },
  muted: { color: '#70665D' },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: '#E8DCD0', marginHorizontal: 16 },
  field: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  fieldLabel: { fontSize: 12.5, fontWeight: '600', color: '#7A6E64', marginBottom: 2 },
  input: { fontSize: 16, color: '#241F1B', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#E8DCD0' },
  inputFocused: { borderBottomColor: '#B74108' },
  readonly: { fontSize: 16, color: '#70665D', paddingVertical: 10 },
  dobRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dobInput: { flex: 1 },
  choose: { minHeight: 44, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, backgroundColor: '#F6E1D3', alignItems: 'center', justifyContent: 'center' },
  chooseText: { fontSize: 14, fontWeight: '600', color: '#B74108' },
  message: { marginTop: 12, fontSize: 14, lineHeight: 19 },
  success: { color: '#1F6B3B' },
  failure: { color: '#B3261E' },
  save: { marginTop: 16, minHeight: 50, borderRadius: 25, backgroundColor: '#B74108', alignItems: 'center', justifyContent: 'center' },
  saveBusy: { opacity: 0.55 },
  saveText: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
  footnote: { marginTop: 16, fontSize: 12, lineHeight: 17, color: '#70665D' },
});
