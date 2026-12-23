import { memo, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Text } from '@/design/Text';

export const WHEEL_ROW_HEIGHT = 46;
export const WHEEL_HEIGHT = WHEEL_ROW_HEIGHT * 5;
const EDGE_PADDING = WHEEL_ROW_HEIGHT * 2;
const SETTLE_DELAY = 120;

type Props = {
  options: string[];
  index: number;
  onChange: (index: number) => void;
  label: string;
  motionEnabled: boolean;
  style?: StyleProp<ViewStyle>;
};

function clampIndex(value: number, count: number): number {
  return Math.min(Math.max(value, 0), Math.max(count - 1, 0));
}

export const DateWheel = memo(function DateWheel({ options, index, onChange, label, motionEnabled, style }: Props) {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [ready, setReady] = useState(false);
  const alignedRef = useRef(false);
  const indexRef = useRef(index);
  const countRef = useRef(options.length);
  const onChangeRef = useRef(onChange);
  const motionRef = useRef(motionEnabled);
  const initialOffsetRef = useRef(index * WHEEL_ROW_HEIGHT);
  const offsetRef = useRef(initialOffsetRef.current);
  const lastSeenOffsetRef = useRef(initialOffsetRef.current);
  const programmaticTargetRef = useRef<number | null>(null);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  countRef.current = options.length;
  onChangeRef.current = onChange;
  motionRef.current = motionEnabled;

  const clearSettle = () => {
    if (settleTimerRef.current !== null) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  };

  useEffect(() => clearSettle, []);

  const scrollToIndex = (target: number, animated: boolean) => {
    const next = clampIndex(target, countRef.current);
    const y = next * WHEEL_ROW_HEIGHT;
    offsetRef.current = y;
    if (animated && motionRef.current) {
      programmaticTargetRef.current = next;
      scrollRef.current?.scrollTo({ x: 0, y, animated: true });
    } else {
      programmaticTargetRef.current = null;
      scrollRef.current?.scrollTo({ x: 0, y, animated: false });
    }
  };

  const emitFromOffset = (y: number) => {
    const next = clampIndex(Math.round(y / WHEEL_ROW_HEIGHT), countRef.current);
    if (next !== indexRef.current) {
      indexRef.current = next;
      onChangeRef.current(next);
    }
  };

  // External changes (day clamping, a11y actions from a fresh render) scroll into place.
  useEffect(() => {
    if (index === indexRef.current) return;
    indexRef.current = index;
    scrollToIndex(index, true);
  }, [index]);

  const alignInitially = () => {
    if (alignedRef.current) return;
    alignedRef.current = true;
    const y = indexRef.current * WHEEL_ROW_HEIGHT;
    offsetRef.current = y;
    lastSeenOffsetRef.current = y;
    scrollRef.current?.scrollTo({ x: 0, y, animated: false });
    setReady(true);
  };

  const settle = () => {
    settleTimerRef.current = null;
    const currentY = offsetRef.current;
    // Momentum or a native snap is still moving: wait another beat instead of interrupting it.
    if (Math.abs(currentY - lastSeenOffsetRef.current) > 0.5) {
      lastSeenOffsetRef.current = currentY;
      settleTimerRef.current = setTimeout(settle, SETTLE_DELAY);
      return;
    }
    const nearest = clampIndex(Math.round(currentY / WHEEL_ROW_HEIGHT), countRef.current);
    const targetY = nearest * WHEEL_ROW_HEIGHT;
    emitFromOffset(targetY);
    if (Math.abs(currentY - targetY) > 0.5) scrollToIndex(nearest, true);
  };

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y;
    offsetRef.current = y;
    const target = programmaticTargetRef.current;
    if (target !== null) {
      // Ignore intermediate rows while an animated programmatic scroll is travelling.
      if (Math.abs(y - target * WHEEL_ROW_HEIGHT) < 0.5) programmaticTargetRef.current = null;
      return;
    }
    emitFromOffset(y);
  };

  const handleScrollBeginDrag = () => {
    clearSettle();
    programmaticTargetRef.current = null;
  };

  const handleScrollEndDrag = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y;
    offsetRef.current = y;
    programmaticTargetRef.current = null;
    // A short drag can end without momentum, so update now and settle even if no momentum end arrives.
    emitFromOffset(y);
    clearSettle();
    lastSeenOffsetRef.current = y;
    settleTimerRef.current = setTimeout(settle, SETTLE_DELAY);
  };

  const handleMomentumScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    clearSettle();
    const y = event.nativeEvent.contentOffset.y;
    offsetRef.current = y;
    programmaticTargetRef.current = null;
    const nearest = clampIndex(Math.round(y / WHEEL_ROW_HEIGHT), countRef.current);
    const targetY = nearest * WHEEL_ROW_HEIGHT;
    emitFromOffset(targetY);
    if (Math.abs(y - targetY) > 0.5) {
      offsetRef.current = targetY;
      scrollRef.current?.scrollTo({ x: 0, y: targetY, animated: false });
    }
  };

  const goTo = (target: number) => {
    const next = clampIndex(target, countRef.current);
    if (next === indexRef.current) return;
    clearSettle();
    indexRef.current = next;
    scrollToIndex(next, true);
    onChangeRef.current(next);
  };

  const selectedLabel = options[index] ?? '';

  return (
    <View
      style={[styles.wheel, style, !ready && styles.hidden]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{
        min: 1,
        max: Math.max(options.length, 1),
        now: index + 1,
        text: selectedLabel,
      }}
      accessibilityActions={[
        { name: 'increment', label: `Next ${label.toLowerCase()}` },
        { name: 'decrement', label: `Previous ${label.toLowerCase()}` },
      ]}
      onAccessibilityAction={(event) => {
        const action = event.nativeEvent.actionName;
        if (action === 'increment') goTo(indexRef.current + 1);
        else if (action === 'decrement') goTo(indexRef.current - 1);
      }}
    >
      <ScrollView
        ref={scrollRef}
        onContentSizeChange={alignInitially}
        contentOffset={{ x: 0, y: initialOffsetRef.current }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        bounces={false}
        alwaysBounceVertical={false}
        overScrollMode="never"
        scrollEventThrottle={16}
        snapToInterval={WHEEL_ROW_HEIGHT}
        snapToAlignment="start"
        decelerationRate="fast"
        onScroll={handleScroll}
        onScrollBeginDrag={handleScrollBeginDrag}
        onScrollEndDrag={handleScrollEndDrag}
        onMomentumScrollBegin={clearSettle}
        onMomentumScrollEnd={handleMomentumScrollEnd}
      >
        {options.map((option, row) => {
          const distance = Math.abs(row - index);
          return (
            <Pressable key={option} accessible={false} onPress={() => goTo(row)} style={styles.row}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                maxFontSizeMultiplier={1.3}
                style={[
                  styles.rowText,
                  distance === 0 && styles.selectedText,
                  distance === 1 && styles.nearText,
                  distance >= 2 && styles.farText,
                ]}
              >
                {option}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  wheel: { height: WHEEL_HEIGHT, overflow: 'hidden' },
  hidden: { opacity: 0 },
  content: { paddingVertical: EDGE_PADDING },
  row: {
    height: WHEEL_ROW_HEIGHT,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    color: '#807B76',
    textAlign: 'center',
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  selectedText: {
    color: '#211F1C',
    fontSize: 27,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: -0.3,
    opacity: 1,
  },
  nearText: { color: '#807B76', fontSize: 18, lineHeight: 23, fontWeight: '400', opacity: 0.82 },
  farText: { color: '#8A837E', fontSize: 16, lineHeight: 20, fontWeight: '400', opacity: 0.4 },
});
