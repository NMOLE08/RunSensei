import { ResearchPlanJourney } from '@/features/execution/ResearchPlanJourney';
import { WeekTrail, type TrailItem } from '@/features/execution/WeekTrail';
import type { ResearchPlanWorkout } from '@/features/execution/researchPlanPresentation';
import type { ReactElement, ReactNode } from 'react';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('@/features/coaches/useSelectedCoach', () => ({ useSelectedCoach: () => null }));
jest.mock('@/features/coaches/CoachRiveAnimation', () => ({ CoachRiveAnimation: 'Coach' }));
jest.mock('@/design/components', () => ({ AppText: 'Text' }));
jest.mock('@/features/execution/viewModel', () => ({ localDateOnly: () => '2026-12-23' }));
jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: (value: unknown) => [value, jest.fn()],
  useCallback: (callback: unknown) => callback,
  useMemo: (compute: () => unknown) => compute(),
  useRef: (current: unknown) => ({ current }),
  useEffect: jest.fn(),
}));

function tree(node: ReactNode): ReactElement<Record<string, unknown> & { children?: ReactNode }>[] {
  if (Array.isArray(node)) return node.flatMap(tree);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as ReactElement<Record<string, unknown> & { children?: ReactNode }>;
  return [element, ...tree(element.props.children)];
}

const workouts = [28, 25, 23, 21].map(day => ({
  id: String(day), date: '2026-12-' + day, week: day === 28 ? 2 : 1,
  title: 'Easy run', summary: '', target: '30 min', timeline: [],
})) as ResearchPlanWorkout[];

function renderWeek(selectedWeek: number) {
  const onSelectWorkout = jest.fn();
  const element = ResearchPlanJourney({
    plan: { workouts, weeks: 2, goalLabel: '5K' }, selectedWeek,
    states: { '21': 'completed', '23': 'scheduled', '25': 'future', '28': 'future' },
    onWeekChange: jest.fn(), onSelectWorkout,
  });
  const trail = tree(element).find(node => node.type === WeekTrail);
  return { items: trail?.props.items as TrailItem[], onSelectWorkout };
}

test('shows the selected week in date order with earned progress and a single next workout', () => {
  const { items } = renderWeek(1);
  expect(items.map(item => item.id)).toEqual(['21', '23', '25']);
  expect(items.filter(item => item.done).map(item => item.id)).toEqual(['21']);
  expect(items.filter(item => item.next).map(item => item.id)).toEqual(['23']);
  expect(renderWeek(2).items).toMatchObject([{ id: '28', next: false, locked: true }]);
});

test('a locked checkpoint keeps its target private and cannot select a workout', () => {
  const { items, onSelectWorkout } = renderWeek(1);
  expect(items[2].accessibilityLabel).not.toContain('30 min');
  items[2].onPress();
  expect(onSelectWorkout).not.toHaveBeenCalled();
  items[1].onPress();
  expect(onSelectWorkout).toHaveBeenCalledWith(expect.objectContaining({ id: '23' }));
});

test('week navigation respects both ends of the programme', () => {
  const change = jest.fn();
  const controls = (week: number) => tree(WeekTrail({
    goal: '5K', week, weeks: 2, items: renderWeek(week).items, onWeekChange: change,
  })).filter(node => ['Previous week', 'Next week'].includes(String(node.props.accessibilityLabel)));
  const [previous, next] = controls(1);
  expect(previous.props.disabled).toBe(true);
  (next.props.onPress as () => void)();
  expect(change).toHaveBeenCalledWith(2);
  expect(controls(2)[1].props.disabled).toBe(true);
});
