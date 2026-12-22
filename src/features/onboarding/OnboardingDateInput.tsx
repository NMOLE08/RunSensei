import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { displayDate } from './journeyPresentation';
import { AppText } from './JourneyKit';
import { DatePickerDialog } from './DatePickerDialog';

import { dateFromDateOnly, formatLocalDateOnly } from './dateOnly';

export function OnboardingDateInput({
  label,
  value,
  placeholder = 'Choose a date',
  onChange,
  accessibilityHint,
  error,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  accessibilityHint?: string;
  error?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [initialDate, setInitialDate] = useState<Date>(() => dateFromDateOnly(value));
  const openPicker = () => {
    setInitialDate(dateFromDateOnly(value));
    setOpen(true);
  };
  const select = (date: Date) => {
    setOpen(false);
    const next = formatLocalDateOnly(date);
    if (next !== value) onChange(next);
  };
  return (
    <View style={styles.wrap}>
      <AppText variant="meta" style={styles.label}>
        {label}
      </AppText>
      <Pressable
        accessibilityHint={
          error
            ? `${accessibilityHint ?? 'Opens a scrolling date picker.'} ${error}`
            : (accessibilityHint ?? 'Opens a scrolling date picker.')
        }
        accessibilityLabel={`${label}. ${displayDate(value) || placeholder}`}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={openPicker}
        style={[styles.input, error && styles.inputError]}
      >
        <AppText style={[styles.value, !value && styles.placeholder]}>{displayDate(value) || placeholder}</AppText>
        <AppText variant="label" style={styles.link}>
          {value ? 'Change' : 'Select'}
        </AppText>
      </Pressable>
      {error && (
        <AppText accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </AppText>
      )}
      {open && <DatePickerDialog initialDate={initialDate} onCancel={() => setOpen(false)} onDone={select} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { color: '#68615B' },
  input: {
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderColor: '#DDD5CA',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: 56,
    paddingHorizontal: 14,
    gap: 8,
    paddingVertical: 12,
  },
  inputError: { borderColor: '#A3261D', borderWidth: 2 },
  error: { color: '#A3261D', fontSize: 14, lineHeight: 20 },
  value: { flex: 1, color: '#211F1C', fontSize: 16 },
  placeholder: { color: '#68615B' },
  link: { color: '#B63804', fontSize: 14 },
});
