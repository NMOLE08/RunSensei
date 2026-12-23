import { MotionPressable, SegmentIndicator } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';

const gradient = {
  backgroundImage: 'linear-gradient(125deg, #FFF0DC, #FFD3AD)',
} as const;

const OPTIONS: { value: 'metric' | 'imperial'; label: string }[] = [
  { value: 'metric', label: 'Kilometres' },
  { value: 'imperial', label: 'Miles' },
];

export function SettingsTop({
  name,
  email,
  coach,
  onProfile,
}: {
  name: string;
  email: string;
  coach: ReactNode;
  onProfile: () => void;
}) {
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={`My profile. ${name}. ${email}. View profile`}
      onPress={onProfile}
      style={({ pressed }) => [s.panel, gradient, pressed && s.pressed]}
    >
      <View style={s.left}>
        <Text style={s.eyebrow}>MY PROFILE</Text>
        <Text style={s.name} numberOfLines={2} ellipsizeMode="tail">
          {name}
        </Text>
        <View style={s.meta}>
          <Text numberOfLines={1} style={s.email}>{email}</Text>
          <Text style={s.link}>View profile ›</Text>
        </View>
      </View>
      <View style={s.coachWrap}>
        <View pointerEvents="none" style={[s.oval, s.oval1]} />
        <View pointerEvents="none" style={[s.oval, s.oval2]} />
        <View pointerEvents="none" style={[s.oval, s.oval3]} />
        <View style={s.coach}>{coach}</View>
      </View>
    </MotionPressable>
  );
}

export function Units({
  units,
  disabled,
  onSelect,
}: {
  units: 'metric' | 'imperial';
  disabled: boolean;
  onSelect: (value: 'metric' | 'imperial') => void;
}) {
  return (
    <View style={[s.segment, disabled && s.segmentOff]}>
      <SegmentIndicator count={OPTIONS.length} index={units === 'metric' ? 0 : 1} style={s.optionOn} />
      {OPTIONS.map(({ value, label }) => {
        const selected = units === value;
        return (
          <MotionPressable
            key={value}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => { if (!selected) haptic('selection'); onSelect(value); }}
            style={s.option}
          >
            <Text style={[s.optionText, selected && s.optionTextOn]}>{label}</Text>
          </MotionPressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  panel: {
    minHeight: 140,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.65)',
    backgroundColor: '#FFE3C4',
    flexDirection: 'row',
    overflow: 'hidden',
  },
  pressed: { opacity: 0.9 },
  left: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    paddingLeft: 18,
    paddingRight: 10,
    paddingVertical: 16,
  },
  eyebrow: {
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: '#993803',
  },
  name: {
    marginTop: 5,
    fontSize: 23,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: '#1D1A16',
  },
  meta: {
    marginTop: 3,
    alignItems: 'flex-start',
    rowGap: 8,
  },
  email: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    color: '#655344',
  },
  link: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: '#993803',
  },
  coachWrap: {
    width: 100,
    height: 140,
    alignSelf: 'flex-end',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  oval: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.62)',
    borderRadius: 999,
    transform: [{ rotate: '-18deg' }],
  },
  oval1: { width: 190, height: 242, right: -72, bottom: -74 },
  oval2: { width: 150, height: 194, right: -52, bottom: -50 },
  oval3: { width: 110, height: 146, right: -32, bottom: -26 },
  coach: { width: 94, height: 116, zIndex: 1 },
  segment: {
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 4,
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(124,106,88,0.10)',
    backgroundColor: '#F1EEE9',
  },
  segmentOff: { opacity: 0.55 },
  option: {
    flex: 1,
    minHeight: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionOn: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#5B4636',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  optionText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#6F6255',
  },
  optionTextOn: {
    color: '#A8471A',
    fontWeight: '700',
  },
});
