import { trainingProfileEntryPath } from '@/features/onboarding/onboardingNavigation';
import {
  acknowledgeOnboardingPaywall,
  clearPendingOnboardingPaywall,
  continuePastOnboardingPaywall,
  finishOnboarding,
  hasAcknowledgedOnboardingPaywall,
  onboardingPaywallRoute,
  readPendingOnboardingPaywall,
  rememberPendingOnboardingPaywall,
  resolveOnboardingPaywallDestination,
  resumeOnboardingPaywall,
  shouldShowOnboardingPaywall,
} from '@/features/paywall/onboardingPaywall';

const mockSecure = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecure.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecure.set(key, value);
  }),
}));

const ownerId = 'account-a';
const profileDestination = trainingProfileEntryPath('/profile');
const initialContext = {
  ownerId,
  onboardingStatus: 'in_progress' as const,
  flowMode: 'initial' as const,
  returnTo: null,
};

function harness() {
  const order: string[] = [];
  return {
    order,
    retry: jest.fn(async () => {
      order.push('retry');
    }),
    navigate: jest.fn((destination: string) => {
      order.push(`navigate:${destination}`);
    }),
  };
}

beforeEach(() => {
  mockSecure.clear();
  jest.clearAllMocks();
});

it('only allows the normal first onboarding completion through the paywall', () => {
  expect(shouldShowOnboardingPaywall(initialContext)).toBe(true);
  expect(shouldShowOnboardingPaywall({ ...initialContext, onboardingStatus: 'not_started' })).toBe(true);
  expect(shouldShowOnboardingPaywall({ ...initialContext, justCompleted: true })).toBe(true);
  expect(shouldShowOnboardingPaywall({ ...initialContext, onboardingStatus: 'completed' })).toBe(false);
  expect(shouldShowOnboardingPaywall({ ...initialContext, ownerId: null })).toBe(false);
  expect(shouldShowOnboardingPaywall({ ...initialContext, onboardingStatus: null })).toBe(false);
  expect(shouldShowOnboardingPaywall({ ...initialContext, flowMode: 'training_profile' })).toBe(false);
  expect(shouldShowOnboardingPaywall({ ...initialContext, returnTo: '/profile' })).toBe(false);
});

it('shows once for the profile destination and continues to the exact saved path', async () => {
  const { order, retry, navigate } = harness();
  await finishOnboarding({
    ...initialContext,
    justCompleted: true,
    destination: profileDestination,
    retry,
    navigate,
  });

  expect(order).toEqual(['retry', `navigate:${onboardingPaywallRoute(profileDestination)}`]);
  expect(await readPendingOnboardingPaywall(ownerId)).toBe(profileDestination);

  await continuePastOnboardingPaywall(ownerId, profileDestination, navigate);
  expect(navigate).toHaveBeenLastCalledWith(profileDestination);
  expect(order.at(-1)).toBe(`navigate:${profileDestination}`);
  expect(await hasAcknowledgedOnboardingPaywall(ownerId)).toBe(true);
  expect(await readPendingOnboardingPaywall(ownerId)).toBeNull();
});

it('preserves the home destination through the paywall and never repeats it for that owner', async () => {
  const first = harness();
  await finishOnboarding({ ...initialContext, destination: '/', retry: first.retry, navigate: first.navigate });
  expect(first.navigate).toHaveBeenCalledWith('/onboarding-paywall?destination=%2F');
  await continuePastOnboardingPaywall(ownerId, '/', first.navigate);
  expect(first.navigate).toHaveBeenLastCalledWith('/');

  const second = harness();
  await finishOnboarding({
    ...initialContext,
    justCompleted: true,
    destination: '/',
    retry: second.retry,
    navigate: second.navigate,
  });
  expect(second.order).toEqual(['retry', 'navigate:/']);
  expect(second.navigate).not.toHaveBeenCalledWith(expect.stringContaining('/onboarding-paywall'));
});

it('keeps existing accounts and onboarding edits on their direct path', async () => {
  for (const context of [
    { ...initialContext, onboardingStatus: 'completed' as const },
    { ...initialContext, flowMode: 'training_profile' as const, justCompleted: true },
    { ...initialContext, returnTo: '/profile' as const, justCompleted: true },
  ]) {
    const { retry, navigate } = harness();
    await finishOnboarding({ ...context, destination: '/plan', retry, navigate });
    expect(navigate).toHaveBeenCalledWith('/plan');
  }
  expect(await readPendingOnboardingPaywall(ownerId)).toBeNull();
  expect(await hasAcknowledgedOnboardingPaywall(ownerId)).toBe(false);
});

it('handles remounts with the stored destination and redirects after acknowledgement', async () => {
  await rememberPendingOnboardingPaywall(ownerId, profileDestination);
  expect(await resumeOnboardingPaywall({ ownerId })).toEqual({
    action: 'paywall',
    destination: profileDestination,
  });
  expect(
    await resumeOnboardingPaywall({ ownerId, requestedDestination: profileDestination }),
  ).toEqual({ action: 'paywall', destination: profileDestination });

  await acknowledgeOnboardingPaywall(ownerId);
  expect(
    await resumeOnboardingPaywall({ ownerId, requestedDestination: profileDestination }),
  ).toEqual({ action: 'redirect', destination: profileDestination });

  await clearPendingOnboardingPaywall(ownerId);
  expect(await resumeOnboardingPaywall({ ownerId })).toEqual({ action: 'redirect', destination: '/' });
});

it('does not interrupt a direct existing-account visit to the paywall route', async () => {
  expect(
    await resumeOnboardingPaywall({ ownerId, requestedDestination: profileDestination }),
  ).toEqual({ action: 'redirect', destination: profileDestination });
});

it('keeps acknowledgements and pending destinations isolated per account', async () => {
  await finishOnboarding({ ...initialContext, destination: '/', ...harness() });
  await continuePastOnboardingPaywall(ownerId, '/', jest.fn());

  expect(await hasAcknowledgedOnboardingPaywall(ownerId)).toBe(true);
  expect(await hasAcknowledgedOnboardingPaywall('account-b')).toBe(false);

  await rememberPendingOnboardingPaywall('account-b', profileDestination);
  expect(await readPendingOnboardingPaywall('account-b')).toBe(profileDestination);
  expect(await readPendingOnboardingPaywall(ownerId)).toBeNull();
});

it('acknowledges before navigating and clears pending state even after navigation', async () => {
  const order: string[] = [];
  await continuePastOnboardingPaywall(
    ownerId,
    profileDestination,
    () => order.push('navigate'),
    async () => {
      order.push('acknowledge');
    },
    async () => {
      order.push('clear');
    },
  );
  expect(order).toEqual(['acknowledge', 'navigate', 'clear']);
});

it('rejects unsafe or missing destinations and encodes the profile route', () => {
  expect(resolveOnboardingPaywallDestination(undefined)).toBeNull();
  expect(resolveOnboardingPaywallDestination('profile')).toBeNull();
  expect(resolveOnboardingPaywallDestination('//another-app')).toBeNull();
  expect(resolveOnboardingPaywallDestination(profileDestination)).toBe(profileDestination);
  expect(onboardingPaywallRoute(profileDestination)).toBe(
    `/onboarding-paywall?destination=${encodeURIComponent(profileDestination)}`,
  );
});
