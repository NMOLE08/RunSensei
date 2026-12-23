import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';
import LottieView from 'lottie-react-native';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { soapFilm } from './soapFilm';

type Spot = { x: number; y: number; size: number };

export type WeekBubbleProps = {
  day: number;
  label: string;
  originX: number;
  originY: number;
  spot: Spot | null;
  motion: boolean;
};

const BASE_SIZE = 88;
const HALF = BASE_SIZE / 2;
const TAU = Math.PI * 2;
const DEG_TO_RAD = Math.PI / 180;
const POP_DURATION = 280;

const FILM_ROTATIONS_DEG = [-24, 33, 18, -18, 10, 39, -11];

type DropletSpec = {
  angleDeg: number;
  startRadius: number;
  travel: number;
  width: number;
  height: number;
  color: string;
};

const DROPLETS: DropletSpec[] = [
  { angleDeg: -92, startRadius: 37, travel: 15, width: 6, height: 8.5, color: '#FFA571' },
  { angleDeg: -46, startRadius: 35, travel: 19, width: 5, height: 7, color: '#FFD1AA' },
  { angleDeg: -4, startRadius: 38, travel: 14, width: 6.5, height: 6.5, color: '#FFE1AA' },
  { angleDeg: 38, startRadius: 36, travel: 18, width: 5, height: 8, color: '#F29666' },
  { angleDeg: 84, startRadius: 37, travel: 16, width: 4.5, height: 6.5, color: '#FFC591' },
  { angleDeg: 130, startRadius: 35, travel: 20, width: 6, height: 8.5, color: '#FFB68F' },
  { angleDeg: 172, startRadius: 38, travel: 14, width: 5, height: 6, color: '#FFE5BC' },
  { angleDeg: 222, startRadius: 36, travel: 18, width: 4.5, height: 7.5, color: '#F0A066' },
];

type DropletProps = DropletSpec & { pop: { get(): number } };

function Droplet({ pop, angleDeg, startRadius, travel, width, height, color }: DropletProps) {
  const dropletStyle = useAnimatedStyle(() => {
    const progress = pop.get();
    const angle = angleDeg * DEG_TO_RAD;
    const radius = interpolate(
      progress,
      [0, 0.35, 0.6, 1],
      [startRadius, startRadius + travel, HALF * 1.5, HALF * 1.5 + 8],
      Extrapolation.CLAMP,
    );
    return {
      opacity: interpolate(progress, [0, 0.16, 0.26, 0.48, 1], [0, 0, 1, 1, 0], Extrapolation.CLAMP),
      transform: [
        { translateX: Math.cos(angle) * radius },
        { translateY: Math.sin(angle) * radius },
        { rotate: `${angleDeg + 90}deg` },
        { scale: interpolate(progress, [0, 0.6, 1], [1, 0.5, 0.35], Extrapolation.CLAMP) },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        styles.droplet,
        {
          left: HALF - width / 2,
          top: HALF - height / 2,
          width,
          height,
          borderRadius: width / 2,
          backgroundColor: color,
        },
        dropletStyle,
      ]}
    />
  );
}

export function WeekBubble({ day, label, originX, originY, spot, motion }: WeekBubbleProps) {
  const selected = spot !== null;
  const spotX = spot ? spot.x : 0;
  const spotY = spot ? spot.y : 0;
  const spotSize = spot ? spot.size : 0;
  const [engaged, setEngaged] = useState(selected);
  const x = useSharedValue(selected ? spotX : originX);
  const y = useSharedValue(selected ? spotY : originY);
  const scale = useSharedValue(selected ? spotSize / BASE_SIZE : 0.4);
  const phase = useSharedValue(0);
  const pop = useSharedValue(selected ? 0 : 1);
  const wasSelected = useRef(selected);
  const filmRotationDeg = FILM_ROTATIONS_DEG[day] ?? 0;
  const filmScaleX = day === 1 || day === 2 || day === 6 ? -1 : 1;

  useLayoutEffect(() => {
    const was = wasSelected.current;
    wasSelected.current = selected;
    if (selected && !was) setEngaged(true);

    if (!motion) {
      cancelAnimation(x);
      cancelAnimation(y);
      cancelAnimation(scale);
      cancelAnimation(phase);
      phase.set(0);
      if (selected) {
        pop.set(0);
        x.set(spotX);
        y.set(spotY);
        scale.set(spotSize / BASE_SIZE);
      } else {
        pop.set(1);
      }
      return;
    }

    if (selected) {
      if (!was) {
        cancelAnimation(x);
        cancelAnimation(y);
        cancelAnimation(scale);
        cancelAnimation(pop);
        pop.set(0);
        phase.set(0);
        x.set(originX);
        y.set(originY);
        scale.set(0.4);
      } else {
        pop.set(0);
      }
      // Delay repositioning only for previously selected days so outgoing bubbles can collapse first.
      const spring = (to: number) => {
        const animation = withSpring(to, { duration: 400, dampingRatio: 0.8 });
        return was ? withDelay(80, animation) : animation;
      };
      x.set(spring(spotX));
      y.set(spring(spotY));
      scale.set(spring(spotSize / BASE_SIZE));
      return;
    }

    if (was) {
      // Preserve current position/scale during pop; only `pop` animates out.
      cancelAnimation(x);
      cancelAnimation(y);
      cancelAnimation(scale);
      cancelAnimation(phase);
      pop.set(0);
      pop.set(withTiming(1, { duration: POP_DURATION, easing: Easing.linear }));
    }
  }, [selected, spotX, spotY, spotSize, originX, originY, motion, x, y, scale, pop, phase]);

  useEffect(() => {
    if (!selected && engaged) {
      const timer = setTimeout(() => setEngaged(false), motion ? POP_DURATION : 0);
      return () => clearTimeout(timer);
    }
  }, [selected, engaged, motion]);

  // Keep drift independent: `phase` runs on its own timeline, added only in wrapperStyle.
  useEffect(() => {
    if (!motion || !selected) return;
    phase.set(0);
    phase.set(withRepeat(withTiming(1, { duration: 6100 + day * 207, easing: Easing.linear }), -1, false));
    return () => {
      cancelAnimation(phase);
    };
  }, [day, motion, selected, phase]);

  useEffect(
    () => () => {
      cancelAnimation(x);
      cancelAnimation(y);
      cancelAnimation(scale);
      cancelAnimation(phase);
      cancelAnimation(pop);
    },
    [x, y, scale, phase, pop],
  );

  const wrapperStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() - HALF + 3 * Math.sin(TAU * phase.get()) * (motion ? 1 : 0) },
      { translateY: y.get() - HALF + 6 * Math.sin(TAU * phase.get() * 2) * (motion ? 1 : 0) },
      { scale: scale.get() },
    ],
  }));

  const bodyStyle = useAnimatedStyle(() => {
    const progress = pop.get();
    return {
      opacity: interpolate(progress, [0, 0.19, 0.35, 1], [1, 1, 0, 0], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(progress, [0, 0.19, 0.35, 1], [1, 1.12, 0.3, 0.3], Extrapolation.CLAMP) }],
    };
  });

  const ringStyle = useAnimatedStyle(() => {
    const progress = pop.get();
    return {
      opacity: interpolate(progress, [0, 0.15, 0.45, 1], [0, 1, 0.35, 0], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(progress, [0, 0.55, 1], [1, 1.35, 1.55], Extrapolation.CLAMP) }],
    };
  });

  const filmWrapStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${filmRotationDeg + (motion ? 14 * Math.sin(TAU * phase.get() + day * 1.2) : 0)}deg` },
      { scaleX: filmScaleX },
    ],
  }));

  if (!engaged) return null;

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <Animated.View style={[styles.wrap, wrapperStyle]}>
        <Animated.View style={[styles.body, bodyStyle]}>
          <Animated.View style={[styles.filmWrap, filmWrapStyle]}>
            <LottieView
              key={motion ? 'motion' : 'static'}
              style={styles.film}
              source={soapFilm}
              speed={0.85 + day * 0.055}
              loop={motion}
              autoPlay={motion}
              progress={motion ? undefined : 0}
            />
          </Animated.View>
          <View style={styles.labelWrap}>
            <Text numberOfLines={1} allowFontScaling={false} style={styles.label}>
              {label}
            </Text>
          </View>
        </Animated.View>
        <Animated.View style={[styles.ring, ringStyle]} />
        {DROPLETS.map((droplet, index) => (
          <Droplet key={index} pop={pop} {...droplet} />
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, overflow: 'visible' },
  wrap: { position: 'absolute', left: 0, top: 0, width: BASE_SIZE, height: BASE_SIZE, overflow: 'visible' },
  body: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: BASE_SIZE,
    height: BASE_SIZE,
    overflow: 'visible',
  },
  filmWrap: { ...StyleSheet.absoluteFill, overflow: 'visible' },
  film: {
    position: 'absolute',
    left: -4,
    top: -4,
    width: 96,
    height: 96,
    overflow: 'visible',
  },
  labelWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  label: {
    color: '#42291B',
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.5,
    textAlign: 'center',
    includeFontPadding: false,
    textShadowColor: 'rgba(255, 255, 255, 0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  ring: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: BASE_SIZE,
    height: BASE_SIZE,
    borderRadius: HALF,
    borderWidth: 1.5,
    borderColor: 'rgba(238, 138, 78, 0.6)',
  },
  droplet: { position: 'absolute' },
});
