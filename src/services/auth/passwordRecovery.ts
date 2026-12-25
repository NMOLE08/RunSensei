import { createClient } from '@supabase/supabase-js';
import { supabasePublishableKey, supabaseUrl } from '@/config/supabase';

let recoveryClientId = 0;

export function createPasswordRecovery() {
  const { auth } = createClient(supabaseUrl, supabasePublishableKey, {
    auth: {
      storageKey: `torto-password-recovery-${++recoveryClientId}`,
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return {
    async sendCode(email: string) {
      const { error } = await auth.resetPasswordForEmail(email);
      // Per-address delivery and cooldown failures can reveal whether the account exists.
      if (error && (!error.status || error.status >= 500 || error.code === 'over_request_rate_limit')) {
        throw new Error('We couldn’t request a code right now. Try again in a moment.');
      }
    },
    async verifyCode(email: string, code: string, ownerId?: string) {
      const { data, error } = await auth.verifyOtp({ email, token: code, type: 'recovery' });
      if (error || !data.session) {
        if (error && (!error.status || error.status >= 500)) {
          throw new Error('We couldn’t check that code. Check your connection and try again.');
        }
        throw new Error('That code is invalid or expired. Check it or request a new one.');
      }
      if (ownerId && data.session.user.id !== ownerId) {
        await auth.signOut({ scope: 'local' });
        throw new Error('That code doesn’t match the signed-in account.');
      }
    },
    async changePassword(password: string) {
      const { error } = await auth.updateUser({ password });
      if (!error) return;
      if (error.code === 'weak_password') {
        throw new Error('Choose a stronger password with a mix of letters, numbers, and symbols.');
      }
      if (error.code === 'same_password') {
        throw new Error('Choose a password different from your current one.');
      }
      if (error.status === 401 || error.status === 403 || error.code === 'session_not_found') {
        throw new Error('This reset session expired. Request a new code to continue.');
      }
      throw new Error('We couldn’t update your password. Try again or request a new code.');
    },
    async close() {
      // This client holds its session in memory, separate from the signed-in app account.
      await auth.signOut({ scope: 'local' });
    },
  };
}
