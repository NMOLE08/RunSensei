import { createContext, forwardRef, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  I18nManager,
  View,
  Animated,
  Easing,
  Pressable,
  useAnimatedValue,
  type PressableProps,
  type ViewInstance,
  type ViewProps,
} from 'react-native';

// Start still until the OS preference is known. A live change wins over a pending read.
export const MotionEnabled = createContext(false);
export function useSystemMotion() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let pending = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (reduced) => {
      pending = false;
      setEnabled(!reduced);
    });
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (pending) setEnabled(!reduced);
      })
      .catch(() => undefined);
    return () => {
      pending = false;
      subscription.remove();
    };
  }, []);
  return enabled;
}

export function useMotionEnabled() {
  return useContext(MotionEnabled);
}

const easeOut = Easing.bezier(0.2, 0.75, 0.3, 1);
const settle = { toValue: 1, stiffness: 390, damping: 30, mass: 0.75, useNativeDriver: true, isInteraction: false };
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// Animate the actual touch surface so flex layout, refs and hit areas stay intact.
export const MotionPressable = forwardRef<ViewInstance, PressableProps>(function MotionPressable(
  { onPressIn, onPressOut, disabled, style, ...props },
  ref,
) {
  const enabled = useMotionEnabled();
  const scale = useAnimatedValue(1);
  const [pressed, setPressed] = useState(false);
  const pressState = { pressed: pressed && !disabled, hovered: false };

  useEffect(() => {
    if (!enabled || disabled) scale.setValue(1);
    return () => scale.stopAnimation();
  }, [disabled, enabled, scale]);

  return (
    <AnimatedPressable
      {...props}
      ref={ref}
      disabled={disabled}
      style={[
        typeof style === 'function' ? style(pressState) : style,
        enabled && { transform: [{ scale }] },
      ]}
      onPressIn={(event) => {
        setPressed(true);
        if (enabled)
          Animated.timing(scale, {
            toValue: 0.974,
            duration: 85,
            easing: easeOut,
            useNativeDriver: true,
            isInteraction: false,
          }).start();
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        if (enabled) Animated.spring(scale, settle).start();
        onPressOut?.(event);
      }}
    />
  );
});

type RevealProps = ViewProps & {
  replayKey?: string | number;
  delay?: number;
  variant?: 'content' | 'dialog' | 'bar';
};

export function Reveal({ style, delay = 0, replayKey, variant = 'content', ...props }: RevealProps) {
  const enabled = useMotionEnabled();
  const progress = useAnimatedValue(enabled ? 0 : 1);
  const previous = useRef({ enabled, replayKey });
  useLayoutEffect(() => {
    const shouldPlay = enabled && (previous.current.enabled || previous.current.replayKey !== replayKey);
    previous.current = { enabled, replayKey };
    if (!shouldPlay) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      easing: easeOut,
      duration: variant === 'bar' ? 360 : 240,
      delay,
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [enabled, progress, replayKey, delay, variant]);

  const range = (from: number, to: number) => progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  return (
    <Animated.View
      {...props}
      style={[
        style,
        enabled &&
          (variant === 'bar'
            ? { transformOrigin: 'center bottom', transform: [{ scaleY: progress }] }
            : {
                opacity: range(variant === 'dialog' ? 0.45 : 0.72, 1),
                transform: [
                  { translateY: range(variant === 'dialog' ? 14 : 8, 0) },
                  { scale: variant === 'dialog' ? range(0.965, 1) : 1 },
                ],
              }),
      ]}
    />
  );
}

export function SelectionPulse({ active, children }: { active: boolean; children: React.ReactNode }) {
  const enabled = useMotionEnabled();
  const scale = useAnimatedValue(1);
  const previous = useRef(active);
  useEffect(() => {
    const pulse = enabled && active && !previous.current;
    previous.current = active;
    if (!pulse) {
      scale.setValue(1);
      return;
    }
    scale.setValue(0.89);
    const animation = Animated.spring(scale, { ...settle, damping: 19 });
    animation.start();
    return () => animation.stop();
  }, [active, enabled, scale]);
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

// The inset layer measures the usable track, independent of screen width or font scaling.
export function SegmentIndicator({
  count,
  index,
  style,
}: {
  count: number;
  index: number;
  style: ViewProps['style'];
}) {
  const enabled = useMotionEnabled();
  const [width, setWidth] = useState(0);
  const position = useAnimatedValue(index);
  useEffect(() => {
    if (!enabled) {
      position.setValue(index);
      return;
    }
    const animation = Animated.spring(position, { ...settle, toValue: index, overshootClamping: true });
    animation.start();
    return () => animation.stop();
  }, [position, enabled, index]);

  const step = ((I18nManager.isRTL ? -1 : 1) * width) / count;
  const offset = useMemo(() => Animated.multiply(position, step), [position, step]);
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: 4, bottom: 4, left: 4, right: 4 }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <Animated.View
        style={[
          style,
          {
            borderRadius: 999,
            height: '100%',
            width: `${100 / count}%`,
            transform: [{ translateX: enabled && width ? offset : index * step }],
            opacity: width ? 1 : 0,
          },
        ]}
      />
    </View>
  );
}
