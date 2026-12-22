import { MotionPressable } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

const COLORS = {
  page: '#FCFAF6',
  panel: '#FFFFFF',
  ink: '#211F1C',
  secondary: '#68615B',
  border: '#E9E2D9',
  active: '#C44209',
  activePressed: '#A53607',
  peach: '#FFF0E3',
  peachPressed: '#FFE6D1',
  neutralBar: '#DCD2C6',
  control: '#B3A79B',
  white: '#FFFFFF',
  pressedSurface: '#FAF5EF',
} as const;

const SPARK_BARS = [14, 23, 17, 29, 20, 26, 15] as const;

export function DayGrid({
  names,
  selected,
  onToggle,
  target,
}: {
  names: readonly string[];
  selected: readonly number[];
  onToggle: (day: number) => void;
  target: 2 | 3;
}) {
  const { width: viewportWidth, fontScale } = useWindowDimensions();
  const contentWidth = Math.min(560, viewportWidth - 40);
  const countSize = contentWidth < 320 ? 27 : contentWidth < 350 ? 32 : 38;
  const chosen = new Set(selected.filter((day) => day >= 0 && day < 7));
  const openDays = chosen.size;
  const remaining = target - openDays;
  const count = Math.abs(remaining);
  const days = count === 1 ? 'day' : 'days';
  const hint =
    remaining > 0
      ? `Choose ${count} more ${days}.`
      : remaining < 0
        ? `Deselect ${count} ${days} to fit your new schedule.`
        : 'Tap a selected day to swap it.';

  const renderDay = (index: number) => {
    const shortName = names[index]?.slice(0, 3) ?? '';
    const fullName = names[index] ?? shortName;
    const isSelected = chosen.has(index);
    const disabled = !isSelected && remaining <= 0;

    return (
      <MotionPressable
        key={index}
        accessibilityRole="checkbox"
        accessibilityLabel={fullName}
        accessibilityState={{ checked: isSelected, disabled }}
        disabled={disabled}
        onPress={() => { haptic('selection'); onToggle(index); }}
        style={({ pressed }) => [
          styles.dayKey,
          disabled && styles.dayKeyDisabled,
          isSelected && styles.dayKeySelected,
          pressed && (isSelected ? styles.dayKeySelectedPressed : styles.dayKeyPressed),
        ]}
      >
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={[styles.dayName, isSelected && styles.dayNameSelected]}
        >
          {shortName}
        </Text>
        <View style={[styles.dayMarker, isSelected && styles.dayMarkerSelected]}>
          <Text style={[styles.dayGlyph, isSelected ? styles.dayGlyphSelected : styles.dayGlyphIdle]}>
            {isSelected ? '✓' : disabled ? '–' : '+'}
          </Text>
        </View>
      </MotionPressable>
    );
  };

  return (
    <View style={styles.dayRoot}>
      <View style={styles.summaryPanel}>
        <View style={styles.summaryCopy}>
          <Text
            accessibilityLiveRegion="polite"
            style={[
              styles.summaryCount,
              { fontSize: countSize, lineHeight: countSize + 4, letterSpacing: -countSize * 0.035 },
            ]}
          >
            {remaining < 0 ? `${openDays} selected` : `${openDays} of ${target} days`}
          </Text>
          <Text style={styles.summaryHint}>{hint}</Text>
        </View>

        {fontScale <= 1.2 && contentWidth >= 310 && (
          <View
            style={styles.leafStack}
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View style={[styles.leaf, styles.leafBack]} />
            <View style={[styles.leaf, styles.leafFront]}>
              <View style={styles.leafBinding}>
                <View style={styles.leafRing} />
                <View style={styles.leafRing} />
              </View>
              <View style={styles.sparkRow}>
                {SPARK_BARS.map((height, index) => (
                  <View
                    key={index}
                    style={[styles.sparkBar, { height }, chosen.has(index) ? styles.sparkBarOn : styles.sparkBarOff]}
                  />
                ))}
              </View>
            </View>
          </View>
        )}
      </View>

      <View style={styles.grid}>
        <View style={styles.gridRow}>{[0, 1, 2, 3].map(renderDay)}</View>
        <View style={styles.gridRow}>{[4, 5, 6].map(renderDay)}</View>
      </View>
    </View>
  );
}

export function FrequencyCards({
  minimum,
  selected,
  onSelect,
}: {
  minimum: number;
  selected: number | 'unknown' | '5_plus';
  onSelect: (v: 2 | 3) => void;
}) {
  const options: readonly (2 | 3)[] = minimum === 3 ? [3] : [2, 3];

  return (
    <View style={styles.frequencyRoot} accessibilityRole="radiogroup">
      {options.map((option) => {
        const isSelected = selected === option;

        return (
          <MotionPressable
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={`${option} days a week`}
            accessibilityState={{ checked: isSelected }}
            onPress={() => { if (!isSelected) haptic('selection'); onSelect(option); }}
            style={({ pressed }) => [
              styles.frequencyCard,
              isSelected && styles.frequencyCardSelected,
              pressed && (isSelected ? styles.frequencyCardSelectedPressed : styles.frequencyCardPressed),
            ]}
          >
            <Text accessible={false} style={styles.frequencyNumber}>
              {option}
            </Text>
            <View style={styles.frequencyCopy} accessible={false}>
              <Text style={styles.frequencyLabel}>days a week</Text>
              <View style={styles.lozengeRow}>
                {Array.from({ length: option }, (_, index) => (
                  <View key={index} style={styles.lozenge} />
                ))}
              </View>
            </View>
            <View style={[styles.radio, isSelected && styles.radioSelected]} accessible={false}>
              {isSelected ? <View style={styles.radioDot} /> : null}
            </View>
          </MotionPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  dayRoot: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    gap: 14,
    backgroundColor: COLORS.page,
  },
  summaryPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 18,
    paddingLeft: 20,
    paddingRight: 14,
    borderRadius: 24,
    backgroundColor: COLORS.peach,
    shadowColor: '#8C4A20',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  summaryCopy: {
    flex: 1,
    minWidth: 0,
  },
  summaryCount: {
    color: COLORS.active,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  summaryHint: {
    marginTop: 3,
    color: COLORS.secondary,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  leafStack: {
    width: 88,
    height: 94,
    flexShrink: 0,
  },
  leaf: {
    position: 'absolute',
    width: 66,
    height: 86,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.panel,
    shadowColor: '#6B4A32',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  leafBack: {
    top: 7,
    left: 1,
    transform: [{ rotate: '-8deg' }],
  },
  leafFront: {
    top: 2,
    left: 12,
    paddingHorizontal: 9,
    paddingTop: 10,
    paddingBottom: 10,
    justifyContent: 'space-between',
    transform: [{ rotate: '5deg' }],
  },
  leafBinding: {
    flexDirection: 'row',
    gap: 4,
    paddingLeft: 1,
  },
  leafRing: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: COLORS.active,
    backgroundColor: COLORS.peach,
  },
  sparkRow: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 1,
  },
  sparkBar: {
    width: 4,
    borderRadius: 2,
  },
  sparkBarOn: {
    backgroundColor: COLORS.active,
  },
  sparkBarOff: {
    backgroundColor: COLORS.neutralBar,
  },
  grid: {
    gap: 8,
  },
  gridRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },

  dayKey: {
    flex: 1,

    minHeight: 84,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 4,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.panel,
    shadowColor: '#6B4A32',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  dayKeyDisabled: { opacity: 0.48, elevation: 0, shadowOpacity: 0 },
  dayKeySelected: {
    borderColor: COLORS.active,
    backgroundColor: COLORS.active,
    shadowColor: COLORS.active,
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  dayKeyPressed: {
    backgroundColor: COLORS.pressedSurface,
  },
  dayKeySelectedPressed: {
    backgroundColor: COLORS.activePressed,
  },
  dayName: {
    color: COLORS.ink,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '600',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  dayNameSelected: {
    color: COLORS.white,
  },
  dayMarker: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#D8CEC2',
    backgroundColor: COLORS.page,
  },
  dayMarkerSelected: {
    borderColor: 'rgba(255,255,255,0.85)',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  dayGlyph: {
    textAlign: 'center',
    textAlignVertical: 'center',
  },
  dayGlyphIdle: {
    color: COLORS.secondary,
    fontSize: 18,
    lineHeight: 20,
    fontWeight: '500',
  },
  dayGlyphSelected: {
    color: COLORS.white,
    fontSize: 15,
    lineHeight: 17,
    fontWeight: '800',
  },
  frequencyRoot: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    gap: 12,
    backgroundColor: COLORS.page,
  },
  frequencyCard: {
    minHeight: 112,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.panel,
    shadowColor: '#6B4A32',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  frequencyCardSelected: {
    backgroundColor: COLORS.peach,
    borderColor: COLORS.active,
    shadowColor: COLORS.active,
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  frequencyCardPressed: {
    backgroundColor: COLORS.pressedSurface,
  },
  frequencyCardSelectedPressed: {
    backgroundColor: COLORS.peachPressed,
  },
  frequencyNumber: {
    width: 46,
    color: COLORS.active,
    fontSize: 62,
    lineHeight: 64,
    fontWeight: '800',
    letterSpacing: -2.5,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  frequencyCopy: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  frequencyLabel: {
    color: COLORS.ink,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  lozengeRow: {
    height: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  lozenge: {
    width: 22,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.active,
  },
  radio: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.control,
    backgroundColor: COLORS.panel,
  },
  radioSelected: {
    borderWidth: 2,
    borderColor: COLORS.active,
  },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.active,
  },
});
