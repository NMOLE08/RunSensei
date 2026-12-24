import { MotionPressable } from '@/design/Motion';
import React from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Text } from '@/design/Text';

const COLORS = {
  bg: '#FCFAF6',
  panel: '#FFFFFF',
  ink: '#1C1B18',
  danger: '#A3261D',
  muted: '#6B625A',
  border: '#E8E1D5',
  rule: '#E9E2D7',
  pressed: '#F5F0E7',
  trackOff: '#E6E0D6',
  orange: '#E55B11',
  chevron: '#B3AB9E',
  error: '#B42318',
};

export function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <View style={styles.panel}>{children}</View>
    </View>
  );
}

export function Row({
  label,
  detail,
  onPress,
  right,
  danger,
  disabled,
  expanded,
}: {
  label: string;
  detail?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
  expanded?: boolean;
}) {
  const content = (
    <>
      <View style={styles.labelWrap}>
        <Text style={[styles.label, danger && styles.danger]}>{label}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      {right != null ? <View style={styles.right}>{right}</View> : null}
      {onPress ? (
        <View
          accessible={false}
          style={[styles.chevron, expanded && styles.chevronDown]}
        />
      ) : null}
    </>
  );

  if (!onPress) {
    return <View style={[styles.row, disabled && styles.disabled]}>{content}</View>;
  }

  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={{ disabled: !!disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {content}
    </MotionPressable>
  );
}

export function Rule() {
  return <View style={styles.rule} />;
}

export function Toggle({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
      <Switch
        accessibilityLabel={label}
        accessibilityRole="switch"
        accessibilityState={{ checked: value, disabled: !!disabled }}
        disabled={disabled}
        ios_backgroundColor={COLORS.trackOff}
        onValueChange={onChange}
        thumbColor={COLORS.panel}
        trackColor={{ false: COLORS.trackOff, true: COLORS.orange }}
        value={value}
      />
  );
}

export function Note({ children, error }: { children: React.ReactNode; error?: boolean }) {
  return (
    <Text
      accessibilityLiveRegion="polite"
      accessibilityRole="text"
      style={[styles.note, error && styles.noteError]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  group: {
    backgroundColor: COLORS.bg,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: COLORS.ink,
    marginBottom: 10,
  },
  panel: {
    backgroundColor: COLORS.panel,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  row: {
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  pressed: { backgroundColor: COLORS.pressed },
  disabled: { opacity: 0.4 },
  labelWrap: { flex: 1 },
  label: {
    fontSize: 16,
    fontWeight: '500',
    color: COLORS.ink,
  },
  danger: { color: COLORS.danger },
  detail: {
    fontSize: 13,
    lineHeight: 17,
    color: COLORS.muted,
    marginTop: 2,
  },
  right: {
    marginLeft: 8,
    alignItems: 'flex-end',
  },
  chevron: {
    width: 8,
    height: 8,
    marginLeft: 8,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: COLORS.chevron,
    transform: [{ rotate: '-45deg' }],
  },
  chevronDown: { transform: [{ rotate: '45deg' }] },
  rule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.rule,
    marginLeft: 16,
  },
  note: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.muted,
    padding: 16,
  },
  noteError: { color: COLORS.error },
});
