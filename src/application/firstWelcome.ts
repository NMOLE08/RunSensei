import { getAuthenticatedAccountId, getLocalAccount, saveLocalAccount } from './localAccount';
import { updateRemoteDisplayName } from '@/services/account/onboardingProgress';
import { supabase } from '@/services/auth/supabase';

export async function finishFirstWelcome(owner: string, input: string) {
  const name = input.trim();
  if (!name || name.length > 100) throw new Error('Invalid name');
  const account = await getLocalAccount(owner);
  if (!account || await getAuthenticatedAccountId() !== owner) throw new Error('Account changed');
  await updateRemoteDisplayName(name);
  await saveLocalAccount({ ...account, displayName: name });
  // Keep this flag separate from the assessment, including its replay and reset flows.
  if (await getAuthenticatedAccountId() !== owner) throw new Error('Account changed');
  const { error } = await supabase.auth.updateUser({ data: { torto_welcomed: true } });
  if (error) throw error;
}
