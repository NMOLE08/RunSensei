import { type ReactNode, useEffect, useState } from 'react';
import { router, useSegments } from 'expo-router';
import AccountLoading from './AccountLoading';
import { AppText, Button, Card, Screen } from '@/design/components';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import type { CoachId } from '@/domain/coachSelection';
import { readCachedOnboardingState } from '@/services/account/accountStateCache';
import { useAuth, type AuthStatus } from './AuthProvider';
import type { RemoteOnboardingProgress } from '@/services/account/onboardingProgress';

const onboardingSteps = new Set(['running', 'performance', 'goal', 'availability', 'assessment', 'coach']);

export function requiredAccountRoute(status: AuthStatus, onboarding: RemoteOnboardingProgress | null, welcomed = false): string | null {
  if (status === 'signed_out' || status === 'network_error') return '/auth';
  if (status !== 'ready') return null;
  if (onboarding?.status === 'not_started' && !welcomed) return '/welcome';
  if (onboarding?.status !== 'completed') return `/onboarding/${onboardingSteps.has(onboarding?.currentStep ?? '') ? onboarding?.currentStep : 'goal'}`;
  return '/';
}

export function AuthBoundary({ children }: { children: ReactNode }) {
  const auth = useAuth(); const segments = useSegments();
  const isAuth = segments[0] === 'auth'; const isOnboarding = segments[0] === 'onboarding';
  const isPasswordRecovery = segments[0] === 'reset-password';
  const isWelcome = segments[0] === 'welcome';
  const required = requiredAccountRoute(auth.status, auth.onboarding, auth.user?.user_metadata?.torto_welcomed === true);
  // Completed runners may re-open an onboarding section to edit saved facts.
  const editingCompletedOnboarding = auth.status === 'ready' && auth.onboarding?.status === 'completed' && isOnboarding;
  const redirect = required && !editingCompletedOnboarding && (
    required === '/auth' ? !isAuth && !isPasswordRecovery :
    required === '/welcome' ? !isWelcome :
    required === '/' ? isAuth || isWelcome || isOnboarding : !isOnboarding
  );
  useEffect(() => {
    if (redirect && required) router.replace(required as never);
  }, [redirect, required]);
  if (auth.status === 'initializing') return <Loading title="Checking your account…" />;
  if (auth.status === 'account_transition_blocked') return <AccountTransitionRecovery />;
  if (redirect && (required !== '/' || isWelcome)) return <Loading title={required === '/auth' ? 'Opening sign-in…' : 'Getting started…'} />;
  return <>{children}</>;
}

export function coachFromOnboarding(progress: RemoteOnboardingProgress | null): CoachId | null {
  const coach = progress?.answers?.coachId;
  return coach === 'moss' || coach === 'jett' ? coach : null;
}

function Loading({ title }: { title: string }) {
  const auth = useAuth();
  const ownerId = auth.user?.id;
  const [cached, setCached] = useState<{ ownerId: string; coach: CoachId | null } | null>(null);
  const currentProgress = auth.status === 'initializing' ? null : auth.onboarding;
  const coach = coachFromOnboarding(currentProgress) ?? (cached && cached.ownerId === ownerId ? cached.coach : null);

  useEffect(() => {
    if (!ownerId || coachFromOnboarding(currentProgress)) return;
    let active = true;
    void readCachedOnboardingState(ownerId)
      .then((progress) => { if (active) setCached({ ownerId, coach: coachFromOnboarding(progress) }); })
      .catch(() => { if (active) setCached({ ownerId, coach: null }); });
    return () => { active = false; };
  }, [ownerId, currentProgress]);

  return (
    <AccountLoading title={title}>
      {coach && (
        <CoachRiveAnimation key={coach} coach={coach} kind="opening" />
      )}
    </AccountLoading>
  );
}

function AccountTransitionRecovery() { const auth = useAuth(); return <Screen><Card><AppText variant="title">Workout needs recovery</AppText><AppText>{auth.error ?? 'Torto could not safely secure the active recording before the account changed.'}</AppText><AppText>Your recording remains attached to its original account. Retry to secure it before continuing.</AppText><Button label="Try recovery again" onPress={() => { void auth.retry(); }} /></Card></Screen>; }
