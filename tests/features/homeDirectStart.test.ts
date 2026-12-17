import { useEffect, type ReactElement, type ReactNode } from 'react';
import { router } from 'expo-router';
import { AppState } from 'react-native';
import { RunHome } from '@/features/tracker/RunHome';
import { TrackerHome } from '@/features/tracker/TrackerHome';
import { recoverTracker, startTracker } from '@/application/workoutTracker';
import { consumeCoachRun } from '@/application/coachRunIntent';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(() => { throw new Error('Imperative router unavailable before first render'); }) },
  useRouter: () => ({ push: mockPush }),
  useIsFocused: () => true,
  useFocusEffect: jest.fn(),
}));
jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: (initial: unknown) => [typeof initial === 'function' ? initial() : initial, jest.fn()],
  useRef: (current: unknown) => ({ current }),
  useCallback: (callback: unknown) => callback,
  useEffect: jest.fn(),
}));
jest.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 'test-owner' } }) }));
jest.mock('@/application/workoutTracker', () => ({ recoverTracker: jest.fn(), startTracker: jest.fn() }));
jest.mock('@/features/coaches/useSelectedCoach', () => ({ useSelectedCoach: () => null }));
jest.mock('@/features/coaches/CoachRiveAnimation', () => ({ CoachRiveAnimation: 'CoachRiveAnimation' }));
jest.mock('@/design/components', () => ({ AppText: 'AppText', Button: 'Button', Card: 'Card', Screen: 'Screen' }));
jest.mock('@/features/tracker/TrackerHomeView', () => ({ TrackerHomeView: 'TrackerHomeView' }));
jest.mock('@/features/tracker/useTrackerHistory', () => ({ useTrackerHistory: () => ({ items: [], pendingCheckins: [], status: 'ready', reload: jest.fn() }) }));
jest.mock('@/features/execution/usePlanAvailability', () => ({ usePlanAvailability: () => ({ status: 'loading', data: null, reload: jest.fn() }) }));
jest.mock('@/features/tracker/useTrackerUnits', () => ({ useTrackerUnits: () => ({ units: 'metric', status: 'ready' }) }));
jest.mock('@/features/tracker/PendingResearchCheckinCard', () => ({ PendingResearchCheckinCard: 'PendingResearchCheckinCard' }));

function elements(node: ReactNode): ReactElement<Record<string, unknown> & { children?: ReactNode }>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as ReactElement<Record<string, unknown> & { children?: ReactNode }>;
  return [element, ...elements(element.props.children)];
}

// The press handlers intentionally return void; drain their known promise chain.
async function completeStart() { for (let index = 0; index < 12; index += 1) await Promise.resolve(); }
const saved = { session: { id: 'existing-recording' } } as Awaited<ReturnType<typeof recoverTracker>>;
const recover = jest.mocked(recoverTracker);
const start = jest.mocked(startTracker);
const effect = jest.mocked(useEffect);

beforeEach(() => {
  jest.clearAllMocks();
  effect.mockReset();
  consumeCoachRun(undefined);
});

describe('Home', () => {
  function pressStart(label: 'Start a run' | 'Start a walk') {
    AppState.currentState = 'active';
    effect
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(callback => { callback(); });
    const tree = RunHome();
    return elements(tree).find(element => element.props.label === label)!.props.onPress as () => void;
  }

  test('Home starts a run through the coach intent and opens the live recording', () => {
    pressStart('Start a run')();
    expect(consumeCoachRun('run')).toBe(true);
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/run', params: { mode: 'run', autostart: '1' } });
    expect(start).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  test('Home starts a walk through the coach intent and opens the live recording', () => {
    pressStart('Start a walk')();
    expect(consumeCoachRun('walk')).toBe(true);
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/run', params: { mode: 'walk', autostart: '1' } });
    expect(start).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  test('Home ignores a repeated tap after starting', () => {
    const press = pressStart('Start a run');
    press();
    press();
    expect(consumeCoachRun('run')).toBe(true);
    expect(consumeCoachRun('run')).toBe(false);
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/run', params: { mode: 'run', autostart: '1' } });
    expect(start).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('Tracker', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    recover.mockReset();
    start.mockReset().mockResolvedValue(undefined);
  });

  function pressStart() {
    return TrackerHome().props.onStart as () => void;
  }

  test('Tracker starts GPS and opens the live recording with its context router', async () => {
    recover.mockResolvedValueOnce(null).mockResolvedValueOnce(saved);
    pressStart()();
    await completeStart();
    expect(start).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledWith({ mode: 'run', timerOnly: false });
    expect(mockPush).toHaveBeenCalledWith('/run?direct=1');
    expect(router.push).not.toHaveBeenCalled();
  });

  test('Tracker reopens an existing recording without starting another', async () => {
    recover.mockResolvedValue(saved);
    pressStart()();
    await completeStart();
    expect(start).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/run?direct=1');
  });

  test('Tracker ignores a repeated tap while GPS recovery is pending', async () => {
    let resolveRecovery!: (value: Awaited<ReturnType<typeof recoverTracker>>) => void;
    recover.mockImplementationOnce(() => new Promise(resolve => { resolveRecovery = resolve; })).mockResolvedValueOnce(saved);
    const press = pressStart();
    press();
    press();
    expect(recover).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
    resolveRecovery(null);
    await completeStart();
    expect(start).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledTimes(1);
  });
});
