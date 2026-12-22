import type { ReactElement } from 'react';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { AuthApiError } from '@supabase/supabase-js';

const mockSetStatus = jest.fn();
const mockGetSession = jest.fn();
const mockGetUser = jest.fn();
const mockSignOut = jest.fn();
const mockClearActiveAccount = jest.fn();
const mockPrepareExit = jest.fn();
const mockBootstrap = jest.fn();
const mockUser = { id: 'runner-a', email: 'runner@example.test' };

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: (initial: unknown) => [initial, initial === 'initializing' ? mockSetStatus : jest.fn()],
  useRef: (initial: unknown) => ({ current: initial }),
  useCallback: (fn: unknown) => fn,
  useMemo: (fn: () => unknown) => fn(),
  useEffect: jest.fn(),
}));
jest.mock('@/services/auth/supabase', () => ({
  supabase: { auth: {
    getSession: (...args: unknown[]) => mockGetSession(...args),
    getUser: (...args: unknown[]) => mockGetUser(...args),
    signOut: (...args: unknown[]) => mockSignOut(...args),
  } },
}));
jest.mock('@/application/localAccount', () => ({
  purgeLegacyPlaintextSessionTokens: jest.fn(),
  clearActiveAccount: () => mockClearActiveAccount(),
  refreshLocalAccount: jest.fn(),
  getPersistedActiveAccountId: () => 'runner-a',
}));
jest.mock('@/application/workoutTracker', () => ({
  pendingTrackerAccountTransitionOwner: () => null,
  prepareTrackerForAccountExit: (owner: string) => mockPrepareExit(owner),
}));
jest.mock('@/services/account/onboardingProgress', () => ({
  bootstrapAccount: () => mockBootstrap(),
}));
jest.mock('@/services/account/accountStateCache', () => ({
  cacheOnboardingState: jest.fn(),
}));
jest.mock('@/services/account/accountCloudBackup', () => ({}));
jest.mock('@/services/account/accountActivityRetention', () => ({}));

function restore() {
  const tree = AuthProvider({ children: null }) as ReactElement<{ value: { retry: () => Promise<void> } }>;
  return tree.props.value.retry();
}

beforeEach(() => {
  jest.resetAllMocks();
  mockGetSession.mockResolvedValue({ data: { session: { user: mockUser, access_token: 'stored-access' } }, error: null });
  mockSignOut.mockResolvedValue({ error: null });
  mockBootstrap.mockRejectedValue({ code: '23503', message: 'Missing account' });
});

it.each(['user_not_found', 'session_not_found'] as const)(
  'removes offline access when Supabase rejects the saved account with %s',
  async code => {
    mockGetUser.mockResolvedValue({ error: new AuthApiError('Account no longer exists', 403, code) });
    await restore();
    expect(mockGetUser).toHaveBeenCalledWith('stored-access');
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(mockPrepareExit).toHaveBeenCalledWith(mockUser.id);
    expect(mockClearActiveAccount).toHaveBeenCalledTimes(1);
    expect(mockSetStatus).toHaveBeenLastCalledWith('signed_out');
    expect(mockBootstrap).not.toHaveBeenCalled();
  },
);

it('protects the local recording when the deleted account cannot be detached', async () => {
  mockGetUser.mockResolvedValue({ error: new AuthApiError('Account no longer exists', 403, 'user_not_found') });
  mockPrepareExit.mockRejectedValue(new Error('Could not checkpoint'));
  await restore();
  expect(mockSetStatus).toHaveBeenLastCalledWith('account_transition_blocked');
  expect(mockClearActiveAccount).not.toHaveBeenCalled();
});

it('keeps the network recovery path available when verification fails temporarily', async () => {
  mockGetUser.mockResolvedValue({ error: new AuthApiError('Temporarily unavailable', 503, 'unexpected_failure') });
  await restore();
  expect(mockSignOut).not.toHaveBeenCalled();
  expect(mockSetStatus).toHaveBeenLastCalledWith('network_error');
});

it('checks local ownership before returning to sign-in after a rejected refresh token', async () => {
  mockGetSession.mockResolvedValue({ data: { session: null }, error: new AuthApiError('Invalid refresh token', 400, 'refresh_token_not_found') });
  await restore();
  expect(mockPrepareExit).toHaveBeenCalledWith(mockUser.id);
  expect(mockClearActiveAccount).toHaveBeenCalledTimes(1);
  expect(mockSetStatus).toHaveBeenLastCalledWith('signed_out');
});
