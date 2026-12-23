import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as Linking from 'expo-linking';
import { isAuthError, isAuthSessionMissingError, type Session, type User } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { clearActiveAccount, getPersistedActiveAccountId, purgeLegacyPlaintextSessionTokens, refreshLocalAccount } from '@/application/localAccount';
import { bootstrapAccount, type RemoteOnboardingProgress } from '@/services/account/onboardingProgress';
import { cacheOnboardingState } from '@/services/account/accountStateCache';
import { completeAuthRedirect, supabase } from '@/services/auth/supabase';
import { pendingTrackerAccountTransitionOwner, prepareTrackerForAccountExit } from '@/application/workoutTracker';
import { initializeAccountBackup, syncAccountData } from '@/services/account/accountCloudBackup';
import { archiveOldActivities } from '@/services/account/accountActivityRetention';

export type AuthStatus = 'initializing' | 'signed_out' | 'ready' | 'network_error' | 'account_transition_blocked';
type AuthContextValue = { status: AuthStatus; user: User | null; onboarding: RemoteOnboardingProgress | null; error: string | null; cloudBackupError: string | null; retry: () => Promise<void>; signOut: () => Promise<void> };
const AuthContext = createContext<AuthContextValue | null>(null);

const localAccount = (user: User) => ({ id: user.id, email: user.email ?? '', displayName: typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : typeof user.user_metadata?.name === 'string' ? user.user_metadata.name : null });
export function resolveTransitionOwnerId(blockedOwnerId: string | null, visibleOwnerId: string | null, persistedOwnerId: string | null): string | null { return blockedOwnerId ?? visibleOwnerId ?? persistedOwnerId; }
export async function preparePersistedAccountExit(
  blockedOwnerId: string | null,
  visibleOwnerId: string | null,
  loadPersistedOwner: () => Promise<string | null> = getPersistedActiveAccountId,
  prepareExit: (ownerId: string) => Promise<void> = prepareTrackerForAccountExit,
  loadPendingOwner: () => Promise<string | null> = pendingTrackerAccountTransitionOwner,
): Promise<{ ownerId: string | null; error: unknown | null }> {
  let pendingOwnerId: string | null = null;
  let persistedOwnerId: string | null = null;
  try { pendingOwnerId = await loadPendingOwner(); persistedOwnerId = await loadPersistedOwner(); }
  catch (error) { return { ownerId: resolveTransitionOwnerId(pendingOwnerId ?? blockedOwnerId, visibleOwnerId, null), error }; }
  const ownerId = resolveTransitionOwnerId(pendingOwnerId ?? blockedOwnerId, visibleOwnerId, persistedOwnerId);
  if (!ownerId) return { ownerId: null, error: null };
  try { await prepareExit(ownerId); return { ownerId, error: null }; }
  catch (error) { return { ownerId, error }; }
}

const rejectedSessionCodes = new Set([
  'user_not_found', 'session_not_found', 'session_expired',
  'refresh_token_not_found', 'refresh_token_already_used', 'bad_jwt',
]);

function isRejectedSession(error: unknown): boolean {
  return isAuthSessionMissingError(error) ||
    (isAuthError(error) && rejectedSessionCodes.has(error.code ?? ''));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('initializing');
  const [user, setUser] = useState<User | null>(null);
  const [onboarding, setOnboarding] = useState<RemoteOnboardingProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cloudBackupError, setCloudBackupError] = useState<string | null>(null);
  const running = useRef(false);
  const statusRef = useRef(status);
  useEffect(() => { statusRef.current = status; }, [status]);
  const userRef = useRef<User | null>(null);
  const transitionOwnerRef = useRef<string | null>(null);
  useEffect(() => { userRef.current = user; }, [user]);

  const blockAccountTransition = useCallback((ownerId: string, caught: unknown) => {
    transitionOwnerRef.current = ownerId;
    // Supabase may already have changed or expired the visible session. Do not
    // present the former user as authenticated while their recording remains
    // intentionally bound to that original owner in SQLite.
    userRef.current = null;
    setUser(null);
    setOnboarding(null);
    setError(caught instanceof Error ? caught.message : 'The active workout could not be secured before changing accounts.');
    setStatus('account_transition_blocked');
  }, []);

  const finishSignedOut = useCallback(async () => {
    const { ownerId, error: exitError } = await preparePersistedAccountExit(transitionOwnerRef.current, userRef.current?.id ?? null);
    try {
      if (exitError) throw exitError;
      await clearActiveAccount();
      transitionOwnerRef.current = null;
      userRef.current = null;
      setUser(null);
      setOnboarding(null);
      setCloudBackupError(null);
      setError(null);
      setStatus('signed_out');
    } catch (caught) {
      if (ownerId) blockAccountTransition(ownerId, caught);
      else {
        setUser(null);
        setOnboarding(null);
        setError(caught instanceof Error ? caught.message : 'Recording ownership could not be verified.');
        setStatus('account_transition_blocked');
      }
    }
  }, [blockAccountTransition]);

  const restore = useCallback(async (inForeground = false) => {
    if (running.current) return;
    running.current = true;
    if (!inForeground) {
      setStatus('initializing');
      setCloudBackupError(null);
    }
    setError(null);
    try {
      await purgeLegacyPlaintextSessionTokens();
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError && !isRejectedSession(sessionError)) {
        setStatus('network_error');
        return;
      }
      const session = data.session;
      if (sessionError || !session?.user) {
        await finishSignedOut();
        return;
      }

      // The locally stored session can outlive a web account deletion.
      const { data: verified, error: verificationError } = await supabase.auth.getUser(session.access_token);
      if (isRejectedSession(verificationError)) {
        // The SDK clears the stored session on local sign-out, even if the
        // remote logout request fails. The rejected account must stay closed.
        await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
        await finishSignedOut();
        return;
      }
      if (verificationError || verified.user?.id !== session.user.id) {
        setStatus('network_error');
        return;
      }
      const currentUser = verified.user;
      if (inForeground && userRef.current?.id === currentUser.id && !transitionOwnerRef.current) return;
      const pendingOwnerId = await pendingTrackerAccountTransitionOwner();
      const previousOwnerId = resolveTransitionOwnerId(pendingOwnerId ?? transitionOwnerRef.current, userRef.current?.id ?? null, await getPersistedActiveAccountId());
      // A blocked owner is a pending tracker-cleanup obligation even when the
      // refreshed Supabase identity is the same account.
      if (previousOwnerId && (previousOwnerId !== currentUser.id || transitionOwnerRef.current === previousOwnerId || pendingOwnerId === previousOwnerId)) {
        try { await prepareTrackerForAccountExit(previousOwnerId); }
        catch (caught) { blockAccountTransition(previousOwnerId, caught); return; }
      }
      transitionOwnerRef.current = null;
      await refreshLocalAccount(localAccount(currentUser));
      setUser(currentUser);
      try {
        const remote = await bootstrapAccount(currentUser);
        await cacheOnboardingState(currentUser.id, remote);
        // An empty phone still restores its backup on startup. When both
        // copies exist, leave sync paused and open the authenticated account.
        setCloudBackupError(await initializeAccountBackup(currentUser.id));
        setOnboarding(remote); setStatus('ready');
      } catch {
        setStatus('network_error');
      }
    } catch (caught) {
      if (transitionOwnerRef.current) {
        blockAccountTransition(transitionOwnerRef.current, caught);
      } else {
        setUser(null); setOnboarding(null); setError(caught instanceof Error ? caught.message : 'Your session could not be restored.'); setStatus('signed_out');
      }
    } finally { running.current = false; }
  }, [blockAccountTransition, finishSignedOut]);

  useEffect(() => {
    const initialRestore = setTimeout(() => { void restore(); }, 0);
    const listener = supabase.auth.onAuthStateChange((event, session: Session | null) => {
      if (event === 'INITIAL_SESSION') return;
      if (event === 'USER_UPDATED' && session && session.user.id === userRef.current?.id
        && statusRef.current === 'ready' && !transitionOwnerRef.current && session.user.user_metadata?.torto_welcomed === true
        && !userRef.current.user_metadata?.torto_welcomed) {
        setUser(session.user);
        return;
      }
      if (session?.user.id === userRef.current?.id && statusRef.current === 'ready' && !transitionOwnerRef.current
        && (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN')) return;
      if (!session) {
        // Restore handles terminal errors and sign-out notifications from its own SDK calls.
        if (!running.current) void finishSignedOut();
        return;
      }
      setTimeout(() => { void restore(); }, 0);
    });
    const receive = ({ url }: { url: string }) => { void completeAuthRedirect(url).then((handled) => { if (handled) return restore(); }).catch((caught) => { setError(caught instanceof Error ? caught.message : 'Google sign-in could not be completed.'); setStatus('signed_out'); }); };
    void Linking.getInitialURL().then((url) => { if (url) receive({ url }); });
    const subscription = Linking.addEventListener('url', receive);
    const foreground = AppState.addEventListener('change', state => {
      if (state === 'active' && statusRef.current === 'ready') void restore(true);
    });
    return () => {
      clearTimeout(initialRestore);
      listener.data.subscription.unsubscribe();
      subscription.remove();
      foreground.remove();
    };
  }, [restore, finishSignedOut]);

  useEffect(() => {
    if (!user || status !== 'ready') return;
    let busy = false;
    const sync = () => {
      if (busy) return;
      busy = true;
      void (async () => {
        try {
          await syncAccountData(user.id);
          const removed = await archiveOldActivities(user.id);
          if (removed > 0) await syncAccountData(user.id, true);
          setCloudBackupError(null);
        } catch (caught) { setCloudBackupError(caught instanceof Error ? caught.message : 'Cloud backup could not be updated.'); }
        finally { busy = false; }
      })();
    };
    sync();
    const interval = setInterval(sync, 60_000);
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active' || state === 'background') sync(); });
    return () => { clearInterval(interval); listener.remove(); };
  }, [user, status]);

  const signOut = useCallback(async () => {
    const prepared = await preparePersistedAccountExit(transitionOwnerRef.current, userRef.current?.id ?? null);
    if (prepared.error) {
      if (prepared.ownerId) blockAccountTransition(prepared.ownerId, prepared.error);
      else { setError(prepared.error instanceof Error ? prepared.error.message : 'Recording ownership could not be verified.'); setStatus('account_transition_blocked'); }
      throw prepared.error;
    }
    const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
    if (signOutError) throw signOutError;
    transitionOwnerRef.current = null;
    await clearActiveAccount(); setUser(null); setOnboarding(null); setCloudBackupError(null); setStatus('signed_out');
  }, [blockAccountTransition]);
  const value = useMemo<AuthContextValue>(() => ({ status, user, onboarding, error, cloudBackupError, retry: restore, signOut }), [status, user, onboarding, error, cloudBackupError, restore, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue { const value = useContext(AuthContext); if (!value) throw new Error('useAuth must be used inside AuthProvider'); return value; }
