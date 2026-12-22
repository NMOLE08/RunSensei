import React, { act } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';
import { DayGrid } from '@/features/onboarding/TrainingWeek';
import { haptic } from '@/services/haptics';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'view' },
  FadeIn: { delay: () => ({ duration: () => undefined }) },
  FadeOut: { duration: () => undefined },
}));
jest.mock('lottie-react-native', () => 'film');
jest.mock('@/features/onboarding/WeekBubble', () => ({ WeekBubble: 'bubble' }));
jest.mock('@/design/Motion', () => ({
  MotionPressable: 'button',
  useMotionEnabled: () => false,
}));
jest.mock('@/services/haptics', () => ({ haptic: jest.fn() }));

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

describe('DayGrid', () => {
  let root: Root | undefined;

  const boxes = () =>
    root!.container.queryAll((node: TestInstance) => node.props.accessibilityRole === 'checkbox');

  const bubbles = () => root!.container.queryAll((node: TestInstance) => node.type === 'bubble');

  const films = () => root!.container.queryAll((node: TestInstance) => node.type === 'film');

  const render = async (selected: number[], target: 2 | 3, onToggle: (day: number) => void) => {
    await act(async () => {
      root!.render(React.createElement(DayGrid, { names: DAYS, selected, target, onToggle }));
    });
  };

  const expectGrid = (selected: number[], unselectedDisabled: boolean) => {
    const nodes = boxes();
    expect(nodes).toHaveLength(7);
    expect(nodes.map((node) => node.props.accessibilityLabel)).toEqual(DAYS);
    expect(nodes.map((node) => node.props.accessibilityState.checked)).toEqual(
      DAYS.map((_, i) => selected.includes(i)),
    );
    expect(nodes.map((node) => node.props.accessibilityState.disabled)).toEqual(
      DAYS.map((_, i) => !selected.includes(i) && unselectedDisabled),
    );
  };

  afterEach(async () => {
    if (root) {
      const current = root;
      root = undefined;
      await act(async () => {
        current.unmount();
      });
    }
    jest.clearAllMocks();
  });

  it('caps additions while keeping selected days toggleable across target changes', async () => {
    const onToggle = jest.fn();
    root = createRoot();

    await render([], 3, onToggle);
    expectGrid([], false);

    await render([0, 2], 2, onToggle);
    expectGrid([0, 2], true);

    await render([0, 2, 4], 2, onToggle);
    expectGrid([0, 2, 4], true);
    expect([0, 2, 4].map((i) => boxes()[i].props.accessibilityState.disabled)).toEqual([false, false, false]);

    onToggle.mockClear();
    (haptic as jest.Mock).mockClear();
    await act(async () => {
      boxes()[2].props.onPress?.();
    });
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith(2);
    expect(haptic).toHaveBeenCalledTimes(1);
    expect(haptic).toHaveBeenCalledWith('selection');

    await render([0, 2], 3, onToggle);
    expectGrid([0, 2], false);

    await render([0, 2, 4], 3, onToggle);
    expectGrid([0, 2, 4], true);
  });

  it('shows paused film placeholders only while nothing is selected', async () => {
    const onToggle = jest.fn();
    root = createRoot();

    await render([], 2, onToggle);
    const placeholders = films();
    expect(placeholders).toHaveLength(2);
    expect(placeholders.map((node) => node.props.loop)).toEqual([false, false]);
    expect(placeholders.map((node) => node.props.autoPlay)).toEqual([false, false]);

    await render([1], 2, onToggle);
    expect(films()).toHaveLength(0);
  });

  it('maps the measured layout to bubble launch origins', async () => {
    const onToggle = jest.fn();
    root = createRoot();

    await render([0, 2], 2, onToggle);

    const measured = root!.container.queryAll(
      (node: TestInstance) => typeof node.props.onLayout === 'function',
    )[0]!;
    await act(async () => {
      measured.props.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 350, height: 310 } },
      });
    });

    const nodes = bubbles();
    expect(nodes).toHaveLength(7);
    expect(nodes.map((node) => node.props.spot)).toEqual([
      expect.any(Object),
      null,
      expect.any(Object),
      null,
      null,
      null,
      null,
    ]);
    expect(nodes[0]!.props.originX).toBe(25);
    expect(nodes[0]!.props.originY).toBe(289);
    expect(nodes[2]!.props.originX).toBe(125);
    expect(nodes[2]!.props.originY).toBe(289);
  });
});
