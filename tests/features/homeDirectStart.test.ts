import type { ReactElement, ReactNode } from 'react';
import { router } from 'expo-router';
import { RunHome } from '@/features/tracker/RunHome';
import { TrackerHome } from '@/features/tracker/TrackerHome';
import { recoverTracker, startTracker } from '@/application/workoutTracker';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: jest.fn(() => { throw new Error('Imperative router unavailable before first render'); }) }, useRouter: () => ({ push: mockPush }), useFocusEffect: jest.fn() }));
jest.mock('react', () => ({ ...jest.requireActual('react'), useState: (initial: unknown) => [typeof initial === 'function' ? initial() : initial, jest.fn()], useRef: (current: unknown) => ({ current }), useCallback: (callback: unknown) => callback, useEffect: jest.fn() }));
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

beforeEach(() => { jest.clearAllMocks(); start.mockResolvedValue(undefined); });

for (const home of ['Home', 'Tracker'] as const) {
  function pressStart() {
    const tree = home === 'Home' ? RunHome() : TrackerHome();
    return (home === 'Home'
      ? elements(tree).find(element => element.props.label === 'Start a run')!.props.onPress
      : tree.props.onStart) as () => void;
  }

  test(`${home} starts GPS and opens the live recording with its context router`, async () => {
    recover.mockResolvedValueOnce(null).mockResolvedValueOnce(saved);
    pressStart()();
    await completeStart();
    expect(start).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledWith({ mode: 'run', timerOnly: false });
    expect(mockPush).toHaveBeenCalledWith('/run?direct=1');
    expect(router.push).not.toHaveBeenCalled();
  });

  test(`${home} reopens an existing recording without starting another`, async () => {
    recover.mockResolvedValue(saved);
    pressStart()();
    await completeStart();
    expect(start).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/run?direct=1');
  });

  test(`${home} ignores a repeated tap while GPS recovery is pending`, async () => {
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
}
