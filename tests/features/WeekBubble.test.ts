import React, { act } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';
import { WeekBubble, type WeekBubbleProps } from '@/features/onboarding/WeekBubble';

jest.mock('lottie-react-native', () => 'film');
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual('react') as typeof import('react');
  const useSharedValue = (initial: number) => {
    const ref = useRef<{ value: number; get: () => number; set: (value: number) => void } | null>(null);
    if (ref.current === null) {
      const shared = {
        value: initial,
        get: () => shared.value,
        set: (value: number) => {
          shared.value = value;
        },
      };
      ref.current = shared;
    }
    return ref.current;
  };
  return {
    __esModule: true,
    default: { View: 'view' },
    useSharedValue,
    useAnimatedStyle: () => ({}),
    cancelAnimation: jest.fn(),
    withSpring: (value: unknown) => value,
    withRepeat: (value: unknown) => value,
    withTiming: (value: unknown) => value,
    withDelay: (_delay: number, value: unknown) => value,
    interpolate: () => 0,
    Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' },
    Easing: {
      linear: (value: number) => value,
      ease: (value: number) => value,
      in: () => (value: number) => value,
      out: () => (value: number) => value,
      inOut: () => (value: number) => value,
    },
  };
});

const SPOT = { x: 100, y: 120, size: 96 };
const BASE: WeekBubbleProps = {
  day: 1,
  label: 'Tuesday',
  originX: 40,
  originY: 200,
  spot: SPOT,
  motion: true,
};

describe('WeekBubble', () => {
  let root: Root | undefined;

  const films = () => root!.container.queryAll((node: TestInstance) => node.type === 'film');

  const render = (props: Partial<WeekBubbleProps> = {}) => {
    act(() => {
      root!.render(React.createElement(WeekBubble, { ...BASE, ...props }));
    });
  };

  const advance = (ms: number) => {
    act(() => {
      jest.advanceTimersByTime(ms);
    });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    root = createRoot();
  });

  afterEach(async () => {
    if (root) {
      const current = root;
      root = undefined;
      await act(async () => {
        current.unmount();
      });
    }
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('pauses the selected film when motion is disabled and plays and loops it when motion is re-enabled', () => {
    render({ motion: false });
    expect(films()).toHaveLength(1);
    expect(films()[0]!.props.loop).toBe(false);
    expect(films()[0]!.props.autoPlay).toBe(false);

    render({ motion: true });
    expect(films()).toHaveLength(1);
    expect(films()[0]!.props.loop).toBe(true);
    expect(films()[0]!.props.autoPlay).toBe(true);
  });

  it('keeps the film during the pop on deselection, cancels removal on rapid reselect, and unmounts it after the pop', () => {
    render();
    expect(films()).toHaveLength(1);

    render({ spot: null });
    expect(films()).toHaveLength(1);

    advance(100);
    expect(films()).toHaveLength(1);

    render({ spot: SPOT });
    advance(300);
    expect(films()).toHaveLength(1);

    render({ spot: null });
    advance(279);
    expect(films()).toHaveLength(1);

    advance(21);
    expect(films()).toHaveLength(0);
  });
});
