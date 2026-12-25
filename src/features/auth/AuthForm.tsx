import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { MotionPressable } from '@/design/Motion';
import { Text } from '@/design/Text';
import { colors } from './AuthBrand';

export function AuthButton({ label, busy = false, disabled = false, filled = false, onPress }: {
  label: string;
  busy?: boolean;
  disabled?: boolean;
  filled?: boolean;
  onPress: () => void;
}) {
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: busy || disabled }}
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        filled && styles.filled,
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <View style={styles.content}>
        {busy && <ActivityIndicator accessible={false} color={filled ? colors.white : colors.ink} />}
        <Text dynamicTypeRamp="headline" style={[styles.label, filled && styles.filledLabel]}>{label}</Text>
      </View>
    </MotionPressable>
  );
}

export function AuthTextButton({ label, disabled, onPress }: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={styles.textButton}
    >
      <Text style={[styles.textButtonLabel, disabled && styles.dimmed]}>{label}</Text>
    </MotionPressable>
  );
}

export const authFieldStyle = StyleSheet.create({
  input: {
    minHeight: 52,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    color: colors.ink,
    fontSize: 16,
  },
});

const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  filled: { backgroundColor: colors.ink, borderColor: colors.ink },
  dimmed: { opacity: 0.55 },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  label: { flexShrink: 1, color: colors.ink, fontSize: 17, fontWeight: '600', lineHeight: 22, textAlign: 'center' },
  filledLabel: { color: colors.white },
  textButton: { minHeight: 44, justifyContent: 'center' },
  textButtonLabel: { color: '#983515', fontSize: 15, fontWeight: '600', textAlign: 'center' },
});
