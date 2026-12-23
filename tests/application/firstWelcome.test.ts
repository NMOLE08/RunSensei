import { finishFirstWelcome } from '@/application/firstWelcome';
import { getAuthenticatedAccountId, getLocalAccount, saveLocalAccount } from '@/application/localAccount';
import { updateRemoteDisplayName } from '@/services/account/onboardingProgress';
import { supabase } from '@/services/auth/supabase';

jest.mock('@/application/localAccount', () => ({
  getLocalAccount: jest.fn(), saveLocalAccount: jest.fn(), getAuthenticatedAccountId: jest.fn(),
}));
jest.mock('@/services/account/onboardingProgress', () => ({ updateRemoteDisplayName: jest.fn() }));
jest.mock('@/services/auth/supabase', () => ({ supabase: { auth: { updateUser: jest.fn() } } }));

const account = { id: 'a', email: 'a@example.com', displayName: 'Old', phone: '123', dateOfBirth: null };
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getAuthenticatedAccountId).mockResolvedValue('a');
  jest.mocked(getLocalAccount).mockResolvedValue(account);
  (supabase.auth.updateUser as jest.Mock).mockResolvedValue({ error: null });
});

it('saves a trimmed profile name and a separate account flag', async () => {
  await finishFirstWelcome('a', '  Sam  ');
  expect(updateRemoteDisplayName).toHaveBeenCalledWith('Sam');
  expect(saveLocalAccount).toHaveBeenCalledWith({ ...account, displayName: 'Sam' });
  expect(supabase.auth.updateUser).toHaveBeenCalledWith({ data: { torto_welcomed: true } });
});
it('leaves the welcome retryable after a failed save', async () => {
  jest.mocked(updateRemoteDisplayName).mockRejectedValue(new Error('offline'));
  await expect(finishFirstWelcome('a', 'Sam')).rejects.toThrow('offline');
  expect(supabase.auth.updateUser).not.toHaveBeenCalled();
});
it('refuses empty names or a different active account', async () => {
  await expect(finishFirstWelcome('a', '   ')).rejects.toThrow();
  jest.mocked(getAuthenticatedAccountId).mockResolvedValue('b');
  await expect(finishFirstWelcome('a', 'Sam')).rejects.toThrow();
  expect(updateRemoteDisplayName).not.toHaveBeenCalled();
});
