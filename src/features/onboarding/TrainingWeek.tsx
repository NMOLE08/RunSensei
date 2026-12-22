import { MotionPressable, useMotionEnabled } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import LottieView from 'lottie-react-native';

import { soapFilm } from './soapFilm';
import { bubbleSpot } from './weekLayout';
import { WeekBubble } from './WeekBubble';

const COLORS = {
  page: '#FCFAF6',
  panel: '#FFFFFF',
  ink: '#211F1C',
  border: '#E9E2D9',
  active: '#C44209',
  peach: '#FFF0E3',
  peachPressed: '#FFE6D1',
  neutral: '#F2EFEA',
  muted: '#68615B',
  plusIdle: '#806F60',
  plusFaint: '#998B7F',
  control: '#B3A79B',
  white: '#FFFFFF',
  pressedSurface: '#FAF5EF',
} as const;

const ghostIn = FadeIn.delay(170).duration(165);
const ghostOut = FadeOut.duration(120);

const STAGE_MIN = 184;
const STAGE_MAX = 274;
const COMPACT_STAGE_DROP = 18;

const SPECKLES = [
  { left: '9%', top: '18%', size: 4 },
  { left: '27%', top: '68%', size: 3 },
  { left: '44%', top: '12%', size: 3 },
  { left: '61%', top: '74%', size: 4 },
  { left: '78%', top: '30%', size: 3 },
  { left: '92%', top: '58%', size: 4 },
] as const;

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
  const { width: viewportWidth, height: viewportHeight } = useWindowDimensions();
  const motion = useMotionEnabled();
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);

  const stageHeight = Math.round(
    Math.max(
      160,
      Math.min(STAGE_MAX, Math.max(STAGE_MIN, viewportHeight * 0.3)) -
        (viewportWidth < 360 ? COMPACT_STAGE_DROP : 0),
    ),
  );

  const contentWidth = area ? area.width : Math.min(560, viewportWidth - 40);
  const markerSize = Math.max(26, Math.min(42, Math.floor(contentWidth / 7) - 6));

  const chosen = new Set(selected.filter((day) => Number.isInteger(day) && day >= 0 && day < 7));
  const ordered = Array.from(chosen).sort((a, b) => a - b);
  const count = ordered.length;
  const remaining = target - count;
  const over = remaining < 0;

  const countText = over ? `${count} selected` : `${count} of ${target} days`;
  const hint =
    remaining === 0
      ? 'Tap a selected day to swap it.'
      : over
        ? `Deselect ${Math.abs(remaining)} ${Math.abs(remaining) === 1 ? 'day' : 'days'} to fit your new schedule.`
        : null;

  const renderStage = () => (
    <View
      style={[styles.stage, { height: stageHeight }]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {SPECKLES.map((dot, index) => (
        <View
          key={index}
          style={[
            styles.speckle,
            { left: dot.left, top: dot.top, width: dot.size, height: dot.size, borderRadius: dot.size / 2 },
          ]}
        />
      ))}

      {ordered.length === 0 &&
        Array.from({ length: target }, (_, index) => {
          const spot = bubbleSpot(contentWidth, stageHeight, target, index);
          return (
            <Animated.View
              key={`ghost-${index}`}
              entering={motion ? ghostIn : undefined}
              exiting={motion ? ghostOut : undefined}
              style={[
                styles.ghost,
                {
                  left: spot.x - spot.size / 2,
                  top: spot.y - spot.size / 2,
                  width: spot.size,
                  height: spot.size,
                },
              ]}
            >
              <LottieView
                source={soapFilm}
                style={styles.ghostFilm}
                loop={false}
                autoPlay={false}
                progress={index * 0.31}
              />
            </Animated.View>
          );
        })}
    </View>
  );

  const renderDay = (name: string, index: number) => {
    const shortName = name.slice(0, 3);
    const fullName = name;
    const isSelected = chosen.has(index);
    const disabled = !isSelected && remaining <= 0;

    return (
      <MotionPressable
        key={index}
        accessibilityRole="checkbox"
        accessibilityLabel={fullName}
        accessibilityState={{ checked: isSelected, disabled }}
        disabled={disabled}
        onPress={() => {
          if (disabled) return;
          haptic('selection');
          onToggle(index);
        }}
        style={({ pressed }) => [
          styles.dayButton,
          disabled && styles.dayButtonDisabled,
          pressed && (isSelected ? styles.dayButtonSelectedPressed : styles.dayButtonPressed),
        ]}
      >
        <Text
          accessible={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.3}
          minimumFontScale={0.65}
          style={[styles.dayLabel, isSelected && styles.dayLabelSelected]}
        >
          {shortName}
        </Text>

        <View
          accessible={false}
          style={[
            styles.marker,
            { width: markerSize, height: markerSize, borderRadius: markerSize / 2 },
            isSelected ? styles.markerSelected : styles.markerIdle,
          ]}
        >
          {isSelected ? (
            <View style={styles.checkGlyph}>
              <View style={styles.checkShort} />
              <View style={styles.checkLong} />
            </View>
          ) : (
            <View style={[styles.plusGlyph, disabled && styles.plusGlyphFaint]}>
              <View
                style={[styles.plusBarH, { backgroundColor: disabled ? COLORS.plusFaint : COLORS.plusIdle }]}
              />
              <View
                style={[styles.plusBarV, { backgroundColor: disabled ? COLORS.plusFaint : COLORS.plusIdle }]}
              />
            </View>
          )}
        </View>
      </MotionPressable>
    );
  };

  return (
    <View style={styles.dayRoot}>
      <View
        style={styles.pickerArea}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setArea((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
        }}
      >
        {renderStage()}

        <View style={styles.row}>{names.map((name, index) => renderDay(name, index))}</View>

        {area ? (
          <View
            style={styles.bubbleLayer}
            pointerEvents="none"
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {names.map((name, index) => {
              const rank = ordered.indexOf(index);
              const spot = rank >= 0 ? bubbleSpot(area.width, stageHeight, count, rank) : null;
              return (
                <WeekBubble
                  key={index}
                  day={index}
                  label={name.slice(0, 3)}
                  originX={(index + 0.5) * (area.width / 7)}
                  originY={area.height - markerSize / 2}
                  spot={spot}
                  motion={motion}
                />
              );
            })}
          </View>
        ) : null}
      </View>

      <View style={styles.progress}>
        <Text accessibilityLiveRegion="polite" style={styles.progressCount}>
          {countText}
        </Text>
        {hint ? <Text style={styles.progressHint}>{hint}</Text> : null}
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
            onPress={() => {
              if (!isSelected) haptic('selection');
              onSelect(option);
            }}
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
    gap: 4,
    backgroundColor: COLORS.page,
  },
  pickerArea: {
    width: '100%',
    position: 'relative',
  },
  stage: {
    width: '100%',
    position: 'relative',
  },
  speckle: {
    position: 'absolute',
    backgroundColor: 'rgba(196, 66, 9, 0.10)',
  },
  ghost: {
    position: 'absolute',
  },
  ghostFilm: {
    width: '100%',
    height: '100%',
    opacity: 0.31,
  },
  row: {
    width: '100%',
    flexDirection: 'row',
    direction: 'ltr',
    alignItems: 'stretch',
  },
  dayButton: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 9,
    paddingTop: 10,
    paddingHorizontal: 3,
    paddingBottom: 0,
    borderRadius: 14,
  },
  dayButtonDisabled: {
    opacity: 0.68,
  },
  dayButtonPressed: {
    backgroundColor: COLORS.pressedSurface,
  },
  dayButtonSelectedPressed: {
    backgroundColor: 'rgba(196, 66, 9, 0.06)',
  },
  dayLabel: {
    color: COLORS.ink,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  dayLabelSelected: {
    color: COLORS.active,
  },
  marker: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerIdle: {
    backgroundColor: COLORS.neutral,
  },
  markerSelected: {
    backgroundColor: COLORS.active,
    shadowColor: COLORS.active,
    shadowOpacity: 0.3,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  plusGlyph: {
    width: 14,
    height: 14,
  },
  plusGlyphFaint: {
    opacity: 0.6,
  },
  plusBarH: {
    position: 'absolute',
    left: 0,
    top: 6,
    width: 14,
    height: 2,
    borderRadius: 1,
  },
  plusBarV: {
    position: 'absolute',
    left: 6,
    top: 0,
    width: 2,
    height: 14,
    borderRadius: 1,
  },
  checkGlyph: {
    width: 18,
    height: 18,
  },
  checkShort: {
    position: 'absolute',
    left: 1,
    top: 10.3,
    width: 7,
    height: 2.4,
    borderRadius: 1.2,
    backgroundColor: COLORS.white,
    transform: [{ rotate: '45deg' }],
  },
  checkLong: {
    position: 'absolute',
    left: 5,
    top: 7.8,
    width: 14,
    height: 2.4,
    borderRadius: 1.2,
    backgroundColor: COLORS.white,
    transform: [{ rotate: '-45deg' }],
  },
  bubbleLayer: {
    ...StyleSheet.absoluteFill,
    direction: 'ltr',
    overflow: 'visible',
  },
  progress: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 12,
    paddingTop: 14,
    paddingBottom: 2,
  },
  progressCount: {
    color: COLORS.active,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    letterSpacing: -0.2,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  progressHint: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    letterSpacing: -0.1,
    textAlign: 'center',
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
