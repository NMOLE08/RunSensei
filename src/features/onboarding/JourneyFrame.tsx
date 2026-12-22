import { MotionPressable, Reveal, useMotionEnabled } from '@/design/Motion';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PropsWithChildren, ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Button, ExitPreviewButton } from './JourneyKit';
import { onboardingProgressPercent } from './journeyProgress';
import { DatePickerBackdropContext, supportsDatePickerBlur } from './datePickerBackdrop';

type Props = PropsWithChildren<{
  title: string;
  description: string;
  chapter?: string;
  position: number;
  total: number;
  initialProgressPercent?: number;
  aside?: ReactNode;
  bottomArt?: ReactNode;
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

function ProgressFill({ target, initialProgressPercent }: { target: number; initialProgressPercent?: number }) {
  const motionEnabled = useMotionEnabled();
  const width = useSharedValue(motionEnabled ? (initialProgressPercent ?? target) : target);
  useLayoutEffect(() => {
    if (motionEnabled) {
      width.set(withTiming(target, { duration: 360, easing: Easing.out(Easing.cubic) }));
    } else {
      width.set(target);
    }
  }, [motionEnabled, target, width]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: `${width.get()}%` as `${number}%`,
  }));

  return <Animated.View style={[styles.fill, animatedStyle]} />;
}

export function JourneyFrame({
  title,
  description,
  chapter,
  position,
  total,
  initialProgressPercent,
  aside,
  bottomArt,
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
  const [datePickerMounted, setDatePickerMounted] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [position]);

  const progressPercent = onboardingProgressPercent(position, total);
  const compact = height < 715;
  const cramped = height < 550 || fontScale > 1.3;
  const inlineActions = cramped && !!onContinue;
  const errorInScroll = !!error && (!onContinue || inlineActions);

  return (
    <DatePickerBackdropContext.Provider value={setDatePickerMounted}>
      <View style={styles.root}>
        <KeyboardAvoidingView
          style={[
            styles.root,
            datePickerMounted && supportsDatePickerBlur ? { filter: [{ blur: 7 }] } : undefined,
          ]}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.column}>
            <View style={[styles.progressRow, compact && { minHeight: 44, paddingVertical: 3 }]}>
              {onBack ? (
                <MotionPressable
                  onPress={onBack}
                  disabled={busy}
                  accessibilityState={{ disabled: busy }}
                  accessibilityRole="button"
                  accessibilityLabel="Go back"
                  hitSlop={8}
                  style={({ pressed }) => [styles.back, pressed && styles.backPressed]}
                >
                  <View style={styles.chevron} />
                </MotionPressable>
              ) : null}
              <View
                style={styles.track}
                accessibilityRole="progressbar"
                accessibilityLabel="Onboarding progress"
                accessibilityValue={{ min: 0, max: 100, now: Math.round(progressPercent) }}
              >
                <ProgressFill target={progressPercent} initialProgressPercent={initialProgressPercent} />
              </View>
              {onExitPreview && <ExitPreviewButton onPress={onExitPreview} />}
            </View>

            <Reveal style={styles.animated} replayKey={position}>
              <ScrollView
                ref={scrollRef}
                style={styles.scroll}
                contentContainerStyle={[
                  styles.content,
                  compact && { paddingTop: 3, paddingBottom: 8 },
                  bottomArt ? styles.withArt : null,
                ]}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.headerRow}>
                  <View style={styles.headerText}>
                    {chapter && !compact && <Text style={styles.chapter}>{chapter}</Text>}
                    <Text
                      style={[styles.title, compact && { fontSize: 28, lineHeight: 32 }]}
                      accessibilityRole="header"
                    >
                      {title}
                    </Text>
                  </View>
                  {aside ? <View style={styles.aside}>{aside}</View> : null}
                </View>

                {description ? (
                  <Text style={[styles.description, compact && { fontSize: 15, lineHeight: 20, marginTop: 6 }]}>
                    {description}
                  </Text>
                ) : null}

                <View style={[styles.body, compact && { gap: 10, marginTop: 10 }]}>{children}</View>

                {bottomArt ? (
                  <View style={[styles.bottomArt, compact && { minHeight: 112 }]}>{bottomArt}</View>
                ) : null}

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
            </Reveal>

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
      </View>
    </DatePickerBackdropContext.Provider>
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
    height: 6,
    borderRadius: 3,
    backgroundColor: BORDER,
  },
  fill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: ACTIVE,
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
  withArt: { flexGrow: 1, paddingBottom: 0 },
  bottomArt: {
    paddingTop: 12,
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 154,
    width: '100%',
    alignSelf: 'center',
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
