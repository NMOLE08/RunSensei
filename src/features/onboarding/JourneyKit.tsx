import { MotionPressable } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import { useState, type PropsWithChildren } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';

const colors = {
  ink: '#211F1C',
  secondary: '#68615B',
  page: '#FCFAF6',
  panel: '#FFFFFF',
  border: '#E9E2D9',
  active: '#C44209',
  activeDeep: '#A33706',
  peach: '#FFF0E3',
  inset: '#F7F1E9',
  taupe: '#CDC3B7',
  white: '#FFFFFF',
} as const;

type Variant = 'meta' | 'label' | 'title' | 'section' | 'body';

export function AppText({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  return <Text {...rest} style={[styles.text, styles[variant], style]} />;
}

export function ExitPreviewButton({ onPress }: { onPress: () => void }) {
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityHint="Discards your preview answers and returns to Settings"
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.exitButton, pressed && styles.exitButtonPressed]}
    >
      <Text adjustsFontSizeToFit numberOfLines={1} style={styles.exitButtonText}>
        Exit preview
      </Text>
    </MotionPressable>
  );
}

export function Card({ style, children }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  disabled = false,
  tone = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'secondary' | 'quiet';
}) {
  const quiet = tone === 'quiet';
  const secondary = tone === 'secondary';
  return (
    <MotionPressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        quiet ? styles.buttonQuiet : secondary ? styles.buttonSecondary : styles.buttonPrimary,
        pressed &&
          !disabled &&
          (quiet ? styles.quietPressed : secondary ? styles.secondaryPressed : styles.buttonPressed),
        disabled && styles.buttonDisabled,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          quiet ? styles.buttonTextQuiet : secondary ? styles.buttonTextSecondary : styles.buttonTextPrimary,
          disabled && { color: colors.secondary },
        ]}
      >
        {label}
      </Text>
    </MotionPressable>
  );
}

export function Field({
  label,
  error = null,
  style,
  onFocus,
  onBlur,
  ...rest
}: TextInputProps & { label: string; error?: string | null }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <AppText variant="label" style={styles.fieldLabel}>
        {label}
      </AppText>
      <TextInput
        {...rest}
        accessibilityHint={error ?? rest.accessibilityHint}
        accessibilityLabel={rest.accessibilityLabel ?? label}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        placeholderTextColor={rest.placeholderTextColor ?? colors.secondary}
        selectionColor={rest.selectionColor ?? colors.active}
        style={[
          styles.input,
          focused && styles.inputFocused,
          !!error && styles.inputError,
          rest.multiline && styles.inputMultiline,
          style,
        ]}
      />
      {error ? (
        <AppText accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

export function Mark({ active, square = false }: { active: boolean; square?: boolean }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.mark,
        square ? styles.markSquare : styles.markRound,
        active ? styles.markActive : styles.markIdle,
      ]}
    >
      {active ? <View style={styles.check} /> : null}
    </View>
  );
}

function prettify(value: string) {
  const text = value.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function Option({
  a11yLabel,
  label,
  onPress,
  selected,
}: {
  a11yLabel: string;
  label: string;
  onPress: () => void;
  selected: boolean;
}) {
  return (
    <MotionPressable
      accessibilityLabel={a11yLabel}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={() => { if (!selected) haptic('selection'); onPress(); }}
      style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && styles.optionPressed]}
    >
      <AppText style={[styles.optionText, selected && styles.optionTextSelected]}>{label}</AppText>
      <Mark active={selected} />
    </MotionPressable>
  );
}

export function Choice<T extends string>({
  label,
  options,
  selected,
  onSelect,
  display,
  compact = false,
  error = null,
}: {
  label: string;
  options: readonly T[];
  selected: T | undefined;
  onSelect: (value: T) => void;
  display?: (value: T) => string;
  compact?: boolean;
  error?: string | null;
}) {
  return (
    <View accessibilityLabel={label} accessibilityRole="radiogroup" style={styles.group}>
      <AppText variant="label">{label}</AppText>
      <View style={[styles.optionList, compact && styles.grid]}>
        {options.map((value) => {
          const text = display ? display(value) : prettify(value);
          if (compact)
            return (
              <MotionPressable
                key={value}
                accessibilityLabel={label + ', ' + text}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected === value }}
                onPress={() => { if (selected !== value) haptic('selection'); onSelect(value); }}
                style={({ pressed }) => [
                  styles.key,
                  selected === value && styles.keyActive,
                  pressed && styles.optionPressed,
                ]}
              >
                <AppText variant="label" style={[styles.keyText, selected === value && styles.keySelectedText]}>
                  {text}
                </AppText>
              </MotionPressable>
            );
          return (
            <Option
              a11yLabel={`${label}, ${text}`}
              key={value}
              label={text}
              onPress={() => onSelect(value)}
              selected={selected === value}
            />
          );
        })}
      </View>
      {error ? (
        <AppText accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

export function BinaryChoice({
  label,
  selected,
  onSelect,
}: {
  label: string;
  selected: boolean | null;
  onSelect: (value: boolean) => void;
}) {
  return (
    <View accessibilityLabel={label} accessibilityRole="radiogroup" style={styles.group}>
      <AppText variant="label">{label}</AppText>
      <View style={styles.binaryRow}>
        <View style={styles.binaryCell}>
          <Option
            a11yLabel={`${label}, Yes`}
            label="Yes"
            onPress={() => onSelect(true)}
            selected={selected === true}
          />
        </View>
        <View style={styles.binaryCell}>
          <Option
            a11yLabel={`${label}, No`}
            label="No"
            onPress={() => onSelect(false)}
            selected={selected === false}
          />
        </View>
      </View>
    </View>
  );
}

export function Toggle({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <MotionPressable
      accessibilityLabel={label}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      onPress={() => { haptic('selection'); onPress(); }}
      style={({ pressed }) => [styles.toggle, selected && styles.toggleSelected, pressed && styles.optionPressed]}
    >
      <Mark active={selected} square />
      <AppText style={[styles.optionText, selected && styles.optionTextSelected]}>{label}</AppText>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  exitButton: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  exitButtonPressed: {
    opacity: 0.6,
  },
  exitButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.activeDeep,
  },
  text: {
    color: colors.ink,
    fontSize: 15,
    lineHeight: 22,
    includeFontPadding: false,
  },
  body: {
    color: colors.secondary,
  },
  meta: {
    color: colors.active,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    fontVariant: ['tabular-nums'],
  },
  label: {
    color: colors.ink,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: -0.15,
  },
  title: {
    color: colors.ink,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  section: {
    color: colors.ink,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  card: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    backgroundColor: colors.panel,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 22,
    borderCurve: 'continuous',
    padding: 16,
    gap: 14,
  },
  button: {
    minHeight: 56,
    paddingVertical: 10,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    paddingHorizontal: 22,
  },
  buttonPrimary: {
    backgroundColor: colors.active,
  },
  buttonSecondary: {
    backgroundColor: colors.peach,
  },
  buttonQuiet: {
    minHeight: 44,
    minWidth: 44,

    paddingHorizontal: 6,
    backgroundColor: 'transparent',
  },
  buttonPressed: {
    backgroundColor: colors.activeDeep,
    opacity: 0.96,
  },
  secondaryPressed: {
    backgroundColor: '#FBE1CB',
    opacity: 0.96,
  },
  quietPressed: {
    backgroundColor: colors.peach,
  },
  buttonDisabled: {
    backgroundColor: '#EDE6DE',
  },
  buttonText: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
    textAlign: 'center',
    includeFontPadding: false,
  },
  buttonTextPrimary: {
    color: colors.white,
  },
  buttonTextSecondary: {
    color: colors.activeDeep,
  },
  buttonTextQuiet: {
    color: colors.active,
    fontSize: 16,
    fontWeight: '600',
  },
  field: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    gap: 7,
  },
  fieldLabel: {
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.1,
  },
  input: {
    minHeight: 54,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.inset,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 22,
  },
  inputFocused: {
    borderColor: colors.active,
  },
  inputError: {
    borderColor: colors.active,
  },
  inputMultiline: {
    minHeight: 108,
    textAlignVertical: 'top',
  },
  error: {
    color: colors.active,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  mark: {
    width: 21,
    height: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markRound: {
    borderRadius: 10.5,
  },
  markSquare: {
    borderRadius: 6,
  },
  markActive: {
    backgroundColor: colors.active,
  },
  markIdle: {
    borderWidth: 1.5,
    borderColor: colors.taupe,
    backgroundColor: 'transparent',
  },
  check: {
    width: 6,
    height: 10,
    marginTop: -2,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: colors.white,
    transform: [{ rotate: '45deg' }],
  },
  group: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    gap: 8,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  key: {
    flexBasis: '29%',
    flexGrow: 1,
    minWidth: 70,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 6,
  },
  keyActive: { backgroundColor: colors.active, borderColor: colors.active },
  keyText: { textAlign: 'center', fontSize: 15 },
  keySelectedText: { color: colors.white },
  optionList: {
    gap: 8,
  },
  option: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 17,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.panel,
  },
  optionSelected: {
    backgroundColor: colors.peach,
    borderColor: colors.active,
    borderWidth: 1.5,
  },
  optionPressed: {
    opacity: 0.82,
  },
  optionText: {
    flex: 1,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
  },
  optionTextSelected: {
    color: colors.activeDeep,
    fontWeight: '600',
  },
  binaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  binaryCell: {
    flex: 1,
  },
  toggle: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 17,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.panel,
  },
  toggleSelected: {
    backgroundColor: colors.peach,
    borderColor: colors.active,
    borderWidth: 1.5,
  },
});
