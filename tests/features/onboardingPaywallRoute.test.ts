import { router } from 'expo-router';
import OnboardingPaywallRoute from '@/app/onboarding-paywall';
import { trainingProfileEntryPath } from '@/features/onboarding/onboardingNavigation';
import {
  acknowledgeOnboardingPaywall,
  hasAcknowledgedOnboardingPaywall,
  readPendingOnboardingPaywall,
  rememberPendingOnboardingPaywall,
} from '@/features/paywall/onboardingPaywall';

const mockStore = new Map<string, string>();
const mockAuth: { status: string; user: { id: string } | null } = { status: 'ready', user: { id: 'account-a' } };
let mockParams: { destination?: string } = {};
let mockStates: unknown[] = [];
let mockStateCursor = 0;
let mockRefs: { current: unknown }[] = [];
let mockRefCursor = 0;
let mockEffects: (() => void | (() => void))[] = [];

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (mockKey: string) => mockStore.get(mockKey) ?? null),
  setItemAsync: jest.fn(async (mockKey: string, mockValue: string) => {
    mockStore.set(mockKey, mockValue);
  }),
}));
jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native', () => ({
  ActivityIndicator: 'ActivityIndicator',
  StyleSheet: { create: <T,>(mockStyles: T) => mockStyles },
  View: 'View',
}));
jest.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => mockAuth }));
jest.mock('../../src/features/billing/Paywall', () => ({
  __esModule: true,
  default: (mockProps: { ownerId: string; onContinue: () => void }) => mockProps,
}), { virtual: true });
jest.mock('react/jsx-runtime', () => ({
  jsx: (mockType: unknown, mockProps: unknown) => ({ type: mockType, props: mockProps }),
  jsxs: (mockType: unknown, mockProps: unknown) => ({ type: mockType, props: mockProps }),
  Fragment: 'Fragment',
}));
jest.mock('react', () => ({
  useState: (mockInitial: unknown) => {
    const mockIndex = mockStateCursor++;
    if (!(mockIndex in mockStates)) {
      mockStates[mockIndex] = typeof mockInitial === 'function'
        ? (mockInitial as () => unknown)()
        : mockInitial;
    }
    const mockSetState = (mockNext: unknown) => {
      mockStates[mockIndex] = typeof mockNext === 'function'
        ? (mockNext as (mockValue: unknown) => unknown)(mockStates[mockIndex])
        : mockNext;
    };
    return [mockStates[mockIndex], mockSetState];
  },
  useRef: (mockInitial: unknown) => {
    const mockIndex = mockRefCursor++;
    mockRefs[mockIndex] ??= { current: mockInitial };
    return mockRefs[mockIndex];
  },
  useEffect: (mockEffect: () => void | (() => void)) => {
    mockEffects.push(mockEffect);
  },
}));

const profileDestination = trainingProfileEntryPath('/profile');
const flush = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

function render() {
  mockStateCursor = 0;
  mockRefCursor = 0;
  mockEffects = [];
  const element = OnboardingPaywallRoute();
  const effect = mockEffects[0];
  return { element, runEffect: () => effect?.() };
}

beforeEach(() => {
  mockStore.clear();
  mockAuth.status = 'ready';
  mockAuth.user = { id: 'account-a' };
  mockParams = { destination: profileDestination };
  mockStates = [];
  mockRefs = [];
  jest.mocked(router.replace).mockClear();
});

it('renders the billing paywall for a pending first completion and continues once to the saved destination', async () => {
  await rememberPendingOnboardingPaywall('account-a', profileDestination);
  const { element: loading, runEffect } = render();
  expect(loading.props.children.props.accessibilityLabel).toBe('Opening your membership');

  runEffect();
  await flush();
  const { element } = render();
  expect(element.type).toEqual(expect.any(Function));
  expect(element.props.ownerId).toBe('account-a');

  element.props.onContinue();
  element.props.onContinue();
  await flush();

  expect(router.replace).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledWith(profileDestination);
  expect(await hasAcknowledgedOnboardingPaywall('account-a')).toBe(true);
  expect(await readPendingOnboardingPaywall('account-a')).toBeNull();
});

it('remounts redirect straight to the preserved destination after acknowledgement', async () => {
  await rememberPendingOnboardingPaywall('account-a', profileDestination);
  await acknowledgeOnboardingPaywall('account-a');
  const { runEffect } = render();
  runEffect();
  await flush();
  const { element } = render();
  expect(element.props.children.props.accessibilityLabel).toBe('Opening your membership');
  expect(router.replace).toHaveBeenCalledWith(profileDestination);
});

it('direct access without a pending first completion goes to the destination without the paywall', async () => {
  mockParams = { destination: '/' };
  const { runEffect } = render();
  runEffect();
  await flush();
  expect(router.replace).toHaveBeenCalledWith('/');
});
