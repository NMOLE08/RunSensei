import type { ReactElement, ReactNode } from 'react';
import { PlanStatus } from '@/features/execution/PlanStatus';
import { UpdateCard } from '@/features/updates/UpdateCard';
import { SummaryHero } from '@/features/tracker/SummaryHero';

function elements(node: ReactNode): ReactElement<Record<string, unknown> & { children?: ReactNode }>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as ReactElement<Record<string, unknown> & { children?: ReactNode }>;
  return [element, ...elements(element.props.children)];
}

test('plan loading exposes progress and recovery allows retry', () => {
  const loading = elements(PlanStatus({ title: 'Loading your plan…', loading: true }));
  expect(loading.some(node => node.props.accessibilityRole === 'progressbar')).toBe(true);
  const retry = jest.fn();
  const unavailable = elements(PlanStatus({ title: 'Unavailable', actionLabel: 'Try again', onAction: retry }));
  expect(unavailable.some(node => node.props.accessibilityRole === 'progressbar')).toBe(false);
  expect(unavailable.find(node => node.props.accessibilityRole === 'button')?.props.onPress).toBe(retry);
});

test('update actions stay disabled during restart and return on failure', () => {
  const onRestart = jest.fn();
  const onLater = jest.fn();
  const render = (restarting: boolean, failed: boolean) =>
    elements(UpdateCard({ restarting, failed, onRestart, onLater }));
  const busy = render(true, false).filter(node => node.props.accessibilityRole === 'button');
  expect(busy.map(node => node.props.disabled)).toEqual([true, true]);
  const failed = render(false, true);
  expect(failed.some(node => node.props.children === 'Try again')).toBe(true);
  expect(failed.filter(node => node.props.accessibilityRole === 'button').map(node => node.props.onPress))
    .toEqual([onRestart, onLater]);
});

test('summary keeps a missing distance distinct from a measured effort', () => {
  const props = { mode: 'run' as const, date: 'Jan 1', unit: 'mi', coach: null,
    milestone: false, active: '4:13', elapsed: '4:14', paused: '0:01', pace: '—', paceUnit: 'min/mi' };
  const missing = elements(SummaryHero({ ...props, distance: '—' }));
  expect(missing.some(node => node.props.children === 'Distance unavailable')).toBe(true);
  const recorded = elements(SummaryHero({ ...props, distance: '3.11', milestone: true }));
  expect(recorded.map(node => node.props.children)).toEqual(expect.arrayContaining(['First 5K complete', '3.11', 'mi', '0:01']));
});
