import type { ReactElement, ReactNode } from 'react';
import type { LiveRunMetrics } from '@/domain/tracking/liveRunMetrics';
import { MapWorkout } from '@/features/tracker/MapWorkout';
import { WorkoutActions, WorkoutHeader } from '@/features/tracker/WorkoutChrome';
import { WorkoutFace } from '@/features/tracker/WorkoutFace';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 44, bottom: 24, left: 0, right: 0 }),
}));
jest.mock('@/features/tracker/TortoRouteMap', () => ({ TortoRouteMap: 'TortoRouteMap' }));
jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: (value: unknown) => [value, jest.fn()],
  useCallback: (callback: unknown) => callback,
  useMemo: (compute: () => unknown) => compute(),
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true, default: () => ({ width: 390, height: 844, fontScale: 1 }),
}));

function metrics(overrides: Partial<LiveRunMetrics> = {}): LiveRunMetrics {
  return {
    sessionId: 'session-1', ownerId: 'owner-1', metricVersion: 3,
    observedAtMs: 1_000, activeElapsedMs: 300_000, distanceMeters: 1_000,
    averagePaceSecPerKm: 300, rollingPaceSecPerKm: 295,
    completedKmSplits: [],
    currentPartialKm: { kilometre: 2, distanceMeters: 500, activeElapsedMs: 150_000, gpsCoverage: 'continuous' },
    gpsQuality: { state: 'reliable', reasonCodes: [], lastReceivedTimestampMs: 1_000, lastAcceptedTimestampMs: 1_000, accuracyMeters: 8 },
    recordingState: 'recording', lastAcceptedLocationTimestampMs: 1_000, guidedPhase: null,
    refreshHealth: { status: 'current', lastAttemptMs: 1_000, lastSuccessMs: 1_000, snapshotCheckpointAtMs: 1_000, snapshotAgeMs: 0, errorStage: null, errorCode: null },
    ...overrides,
  };
}


function elements(node: ReactNode): ReactElement<Record<string, unknown> & { children?: ReactNode }>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as ReactElement<Record<string, unknown> & { children?: ReactNode }>;
  return [element, ...elements(element.props.children)];
}

const base = {
  mode: 'walk' as const, units: 'metric' as const, timerOnly: false, operation: null,
  segments: [[{ latitude: 10, longitude: 10 }]], message: null, error: null,
  onPause: jest.fn(), onResume: jest.fn(), onFinish: jest.fn(), onDiscard: jest.fn(),
};

function screen(overrides: Partial<Parameters<typeof MapWorkout>[0]> = {}) {
  const nodes = elements(MapWorkout({ ...base, metrics: metrics(), ...overrides }));
  const header = nodes.find(n => n.type === WorkoutHeader)!;
  const actions = nodes.find(n => n.type === WorkoutActions)!;
  const face = nodes.find(n => n.type === WorkoutFace)!;
  return {
    nodes, header, face,
    buttons: elements(WorkoutActions(actions.props as Parameters<typeof WorkoutActions>[0]))
      .filter(n => n.props.accessibilityRole === 'button'),
  };
}

test('a live walk uses its GPS segments and exposes only pause', () => {
  const { nodes, face, buttons, header } = screen();
  expect(header.props.title).toBe('Outdoor walk');
  expect(nodes.find(n => n.type === 'TortoRouteMap')?.props.segments).toBe(base.segments);
  expect(face.props).toMatchObject({ distance: '1.00', unit: 'km', time: '5:00', splitPace: '5:00', progress: { km: 2, meters: 500 } });
  expect(buttons.map(n => n.props.accessibilityLabel)).toEqual(['Pause workout']);
  expect(buttons[0].props.onPress).toBe(base.onPause);
});

test('paused state exposes resume, finish and confirmed discard, locked during save', () => {
  const paused = metrics({ recordingState: 'paused' });
  const { buttons, face } = screen({ metrics: paused, units: 'imperial' });
  expect(face.props).toMatchObject({ unit: 'mi', paceUnit: 'min/mi', splitPace: '—' });
  expect(buttons.map(n => n.props.onPress)).toEqual([base.onResume, base.onFinish, base.onDiscard]);
  expect(screen({ metrics: paused, operation: 'finishing' }).buttons.every(n => n.props.disabled)).toBe(true);
});

test('interrupted workouts cannot be resumed and timer-only workouts mount no map', () => {
  const interrupted = screen({ metrics: metrics({ recordingState: 'interrupted' }) });
  expect(interrupted.buttons.map(n => n.props.onPress)).toEqual([base.onFinish, base.onDiscard]);
  const timer = screen({ timerOnly: true });
  expect(timer.nodes.some(n => n.type === 'TortoRouteMap')).toBe(false);
  expect(timer.face.props.timerOnly).toBe(true);
});

test('both tabs remain available when paused but the active tab never toggles itself', () => {
  for (const expanded of [true, false]) {
    const onToggle = jest.fn();
    const nodes = elements(WorkoutHeader({ title: 'Outdoor run', status: 'Paused', quality: 'GPS paused', expanded, paused: true, timerOnly: false, onToggle }));
    const tabs = nodes.filter(n => n.props.accessibilityRole === 'button');
    expect(tabs).toHaveLength(2);
    expect(tabs[expanded ? 1 : 0].props.onPress).toBeUndefined();
    expect(tabs[expanded ? 0 : 1].props.onPress).toBe(onToggle);
  }
});

test('only the Map face shows partial distance, Stats renders its split chart', () => {
  const { face } = screen({ metrics: metrics({ activeElapsedMs: 3750000, distanceMeters: 123456 }) });
  const props = face.props as Parameters<typeof WorkoutFace>[0];
  const compact = elements(WorkoutFace(props));
  expect(compact.some(n => n.props.children === '1:02:30')).toBe(true);
  expect(compact.some(n => n.props.children === '123.46')).toBe(true);
  expect(compact.find(n => n.props.accessibilityRole === 'progressbar')?.props.accessibilityValue)
    .toMatchObject({ now: 500, max: 1000 });
  const expanded = elements(WorkoutFace({ ...props, expanded: true }));
  expect(expanded.some(n => n.props.accessibilityRole === 'progressbar')).toBe(false);
  expect(expanded).toContain(props.splits);
});

test('a GPS gap never supplies a fabricated split pace', () => {
  const { face } = screen({ metrics: metrics({
    currentPartialKm: { kilometre: 1, distanceMeters: 420, activeElapsedMs: 123000, gpsCoverage: 'gaps' },
  }) });
  expect(face.props.splitPace).toBe('—');
});

test('timer-only mode presents no map switch or pace tiles', () => {
  const { header, face } = screen({ timerOnly: true });
  const controls = elements(WorkoutHeader(header.props as Parameters<typeof WorkoutHeader>[0]));
  expect(controls.some(n => n.props.accessibilityRole === 'button')).toBe(false);
  const values = elements(WorkoutFace(face.props as Parameters<typeof WorkoutFace>[0]));
  expect(values.some(n => n.props.children === 'Active time')).toBe(true);
  expect(values.some(n => n.props.children === 'Avg. pace')).toBe(false);
});
