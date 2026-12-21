import { useEffect, useRef, useState } from 'react';
import type { PropsWithChildren, ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Button, ExitPreviewButton } from './JourneyKit';

type Props = PropsWithChildren<{
  title: string;
  description: string;
  chapter: string;
  position: number;
  total: number;
  aside?: ReactNode;
  onBack?: () => void;
  onExitPreview?: () => void;
  busy?: boolean;
  onContinue?: () => void;
  continueLabel?: string;
  continueDisabled?: boolean;
  error?: string | null;
}>;

const INK = '#211F1C';
const MUTED = '#68615B';
const PAGE = '#FCFAF6';
const PANEL = '#FFFFFF';
const BORDER = '#E9E2D9';
const ACTIVE = '#C44209';
const PEACH = '#FFF0E3';

export function JourneyFrame({
  title,
  description,
  chapter,
  position,
  total,
  aside,
  onBack,
  onExitPreview,
  busy,
  onContinue,
  continueLabel,
  continueDisabled,
  error,
  children,
}: Props) {
  const { height, fontScale } = useWindowDimensions();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [rise] = useState(() => new Animated.Value(1));
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => {
        if (alive) setReduceMotion(on);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      rise.stopAnimation();
      rise.setValue(1);
      return;
    }
    rise.setValue(0);
    const animation = Animated.timing(rise, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [position, reduceMotion, rise]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [position]);

  const steps = Math.max(1, Math.floor(total) || 1);
  const current = Math.min(Math.max(1, Math.floor(position) || 1), steps);
  const compact = height < 715;
  const cramped = height < 550 || fontScale > 1.3;
  const inlineActions = cramped && !!onContinue;
  const errorInScroll = !!error && (!onContinue || inlineActions);

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.column}>
        <View style={[styles.progressRow, compact && { minHeight: 44, paddingVertical: 3 }]}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              disabled={busy}
              accessibilityState={{ disabled: busy }}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={8}
              style={({ pressed }) => [styles.back, pressed && styles.backPressed]}
            >
              <View style={styles.chevron} />
            </Pressable>
          ) : null}
          <View
            style={styles.track}
            accessibilityRole="progressbar"
            accessibilityLabel="Onboarding progress"
            accessibilityValue={{ min: 1, max: steps, now: current }}
          >
            {Array.from({ length: steps }).map((_, index) => (
              <View key={index} style={[styles.segment, index < current && styles.segmentDone]} />
            ))}
          </View>
          <Text style={styles.counter} importantForAccessibility="no">
            {current} / {steps}
          </Text>
          {onExitPreview && <ExitPreviewButton onPress={onExitPreview} />}
        </View>

        <Animated.View
          style={[
            styles.animated,
            {
              opacity: rise.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }),
              transform: [
                {
                  translateY: rise.interpolate({
                    inputRange: [0, 1],
                    outputRange: [12, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={[styles.content, compact && { paddingTop: 3, paddingBottom: 8 }]}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.headerRow}>
              <View style={styles.headerText}>
                {!compact && <Text style={styles.chapter}>{chapter}</Text>}
                <Text style={[styles.title, compact && { fontSize: 28, lineHeight: 32 }]} accessibilityRole="header">
                  {title}
                </Text>
              </View>
              {aside ? <View style={styles.aside}>{aside}</View> : null}
            </View>

            <Text style={[styles.description, compact && { fontSize: 15, lineHeight: 20, marginTop: 6 }]}>
              {description}
            </Text>

            <View style={[styles.body, compact && { gap: 10, marginTop: 10 }]}>{children}</View>

            {errorInScroll ? (
              <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}

            {cramped && onContinue ? (
              <View style={styles.inlineAction}>
                <Button label={continueLabel ?? 'Continue'} onPress={onContinue} disabled={continueDisabled} />
              </View>
            ) : null}
          </ScrollView>
        </Animated.View>

        {onContinue && !cramped ? (
          <View style={[styles.footer, compact && { paddingVertical: 6 }]}>
            {error ? (
              <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
            <Button label={continueLabel ?? 'Continue'} onPress={onContinue} disabled={continueDisabled} />
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: PAGE,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: PANEL,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPressed: {
    backgroundColor: PEACH,
  },
  chevron: {
    width: 9,
    height: 9,
    marginLeft: 3,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: INK,
    transform: [{ rotate: '45deg' }],
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    minHeight: 60,
  },
  track: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: BORDER,
  },
  segmentDone: {
    backgroundColor: ACTIVE,
  },
  counter: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
    color: INK,
    fontVariant: ['tabular-nums'],
  },
  animated: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingTop: 12,
    paddingBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  headerText: {
    flex: 1,
  },
  chapter: {
    marginBottom: 10,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: ACTIVE,
  },
  title: {
    fontSize: 34,
    lineHeight: 39,
    letterSpacing: -1,
    fontWeight: '700',
    color: INK,
  },
  aside: {
    width: 86,
    height: 98,
  },
  description: {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 23,
    color: MUTED,
  },
  body: {
    marginTop: 18,
    gap: 18,
  },
  footer: {
    paddingVertical: 12,
    gap: 10,
  },
  inlineAction: {
    marginTop: 22,
  },
  error: {
    marginTop: 16,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
    color: ACTIVE,
  },
});
