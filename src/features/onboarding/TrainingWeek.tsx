import { MotionPressable, useMotionEnabled } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import { createContext, useContext, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/design/Text';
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
  muted: '#68615B',
  white: '#FFFFFF',
  pressedSurface: '#FAF5EF',
} as const;

const ghostIn = FadeIn.delay(170).duration(165);
const ghostOut = FadeOut.duration(120);

export const TrainingDayAction = createContext<{
  onPress: () => void;
  disabled: boolean;
  label: string;
} | null>(null);

const ROW_INSET = 12;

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
  const action = useContext(TrainingDayAction);
  const [row, setRow] = useState<{ width: number; bottom: number } | null>(null);

  const stageHeight = Math.round(
    Math.max(
      160,
      Math.min(STAGE_MAX, Math.max(STAGE_MIN, viewportHeight * 0.3)) -
        (viewportWidth < 360 ? COMPACT_STAGE_DROP : 0),
    ),
  );

  const contentWidth = row ? row.width + ROW_INSET * 2 : Math.min(560, viewportWidth - 40);

  const diameter = Math.max(22, Math.min(42, Math.floor((contentWidth - 2 * ROW_INSET) / 7) - 5));
  const chosen = new Set(selected.filter((day) => Number.isInteger(day) && day >= 0 && day < 7));
  const ordered = Array.from(chosen).sort((a, b) => a - b);
  const count = ordered.length;
  const remaining = target - count;
  const over = remaining < 0;

  const daysLeft = Math.abs(remaining);
  const prompt = over
    ? `Remove ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`
    : `Choose ${daysLeft} more ${daysLeft === 1 ? 'day' : 'days'}`;
  const disabledAction = remaining !== 0 || !action || action.disabled;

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
          pressed && styles.pressed,
        ]}
      >
        <Text
          accessible={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.3}
          minimumFontScale={0.65}
          style={[
            styles.dayLabel,
            isSelected && styles.dayLabelSelected,
            disabled && styles.dayLabelDisabled,
          ]}
        >
          {shortName}
        </Text>
        <View
          style={[
            styles.circle,
            { width: diameter, height: diameter },
            isSelected && styles.selectedCircle,
          ]}
        >
          {isSelected ? (
            <View style={styles.tick} />
          ) : (
            <>
              <View style={styles.plus} />
              <View style={[styles.plus, styles.vertical]} />
            </>
          )}
        </View>
      </MotionPressable>
    );
  };

  return (
    <View style={styles.dayRoot}>
      {renderStage()}
      <View style={styles.dayCard}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Training days</Text>
          <Text accessibilityLiveRegion="polite" style={styles.progressCount}>
            {count} of {target}
          </Text>
        </View>
        <View
          style={styles.row}
          onLayout={({ nativeEvent: { layout } }) => {
            setRow({ width: layout.width, bottom: layout.y + layout.height });
          }}
        >
          {names.map(renderDay)}
        </View>
        <Text style={styles.progressHint}>You can change these days later.</Text>
        <MotionPressable
          accessibilityRole="button"
          accessibilityState={{ disabled: disabledAction }}
          disabled={disabledAction}
          onPress={action?.onPress}
          style={({ pressed }) => [styles.action, disabledAction && styles.waiting, pressed && styles.pressed]}
        >
          <Text style={[styles.actionLabel, disabledAction && styles.waitingLabel]}>
            {remaining === 0 ? action?.label ?? 'Continue' : prompt}
          </Text>
        </MotionPressable>
      </View>
      {row ? (
        <View
          style={styles.bubbleLayer}
          pointerEvents="none"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {names.map((name, index) => {
            const rank = ordered.indexOf(index);
            const spot = rank >= 0 ? bubbleSpot(contentWidth, stageHeight, count, rank) : null;
            return (
              <WeekBubble
                key={index}
                day={index}
                label={name.slice(0, 3)}
                originX={ROW_INSET + (index + 0.5) * (row.width / 7)}
                originY={stageHeight + row.bottom - diameter / 2}
                spot={spot}
                motion={motion}
              />
            );
          })}
        </View>
      ) : null}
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
    backgroundColor: COLORS.page,
  },
  dayCard: {
    backgroundColor: COLORS.panel,
    borderRadius: 28,
    paddingVertical: 22,
    shadowColor: '#63351D',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 22,
    marginBottom: 20,
    gap: 8,
  },
  cardTitle: { flexShrink: 1, fontSize: 18, fontWeight: '700', letterSpacing: -0.5, color: COLORS.ink },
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
    marginHorizontal: ROW_INSET,
    flexDirection: 'row',
    direction: 'ltr',
  },
  dayButton: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 9,
  },
  circle: {
    borderRadius: 32,
    backgroundColor: '#F4F1EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedCircle: {
    backgroundColor: COLORS.active,
    shadowColor: COLORS.active,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 3,
  },
  plus: { position: 'absolute', width: 12, height: 1.6, borderRadius: 1, backgroundColor: '#796A5E' },
  vertical: { transform: [{ rotate: '90deg' }] },
  tick: {
    width: 8,
    height: 14,
    borderBottomWidth: 2.5,
    borderRightWidth: 2.5,
    borderColor: COLORS.white,
    transform: [{ translateY: -1.5 }, { rotate: '45deg' }],
  },
  dayButtonDisabled: { opacity: 0.72 },
  pressed: { opacity: 0.78 },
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
    fontWeight: '700',
  },
  dayLabelDisabled: {
    color: COLORS.muted,
  },
  bubbleLayer: {
    ...StyleSheet.absoluteFill,
    direction: 'ltr',
    overflow: 'visible',
  },
  progressCount: { color: COLORS.active, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  progressHint: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginHorizontal: 16,
    marginTop: 22,
    marginBottom: 32,
  },
  action: {
    marginHorizontal: 18,
    padding: 12,
    minHeight: 54,
    borderRadius: 18,
    backgroundColor: COLORS.active,
    justifyContent: 'center',
  },
  actionLabel: { fontSize: 16, fontWeight: '700', color: COLORS.white, textAlign: 'center' },
  waiting: { backgroundColor: '#FFEAD8' },
  waitingLabel: { color: '#9C3509' },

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
});
