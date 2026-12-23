import * as SecureStore from 'expo-secure-store';
import type { OnboardingReturnTarget } from '@/features/onboarding/onboardingNavigation';
import type { OnboardingFlowMode } from '@/features/onboarding/questionFlow';
import type { RemoteOnboardingStatus } from '@/services/account/onboardingProgress';

export const onboardingPaywallPath = '/onboarding-paywall';

const acknowledgedKey = (ownerId: string) => `torto.onboardingPaywall.acknowledged.${ownerId}`;
const pendingDestinationKey = (ownerId: string) => `torto.onboardingPaywall.pending.${ownerId}`;

export type OnboardingPaywallEligibility = {
  ownerId?: string | null;
  onboardingStatus?: RemoteOnboardingStatus | null;
  justCompleted?: boolean;
  flowMode: OnboardingFlowMode;
  returnTo: OnboardingReturnTarget | null;
};

/** Only the normal first completion may open the paywall; replays, edits and existing accounts never do. */
export function shouldShowOnboardingPaywall({
  ownerId,
  onboardingStatus,
  justCompleted = false,
  flowMode,
  returnTo,
}: OnboardingPaywallEligibility): boolean {
  if (!ownerId || flowMode !== 'initial' || returnTo !== null) return false;
  return justCompleted || onboardingStatus === 'not_started' || onboardingStatus === 'in_progress';
}

export function resolveOnboardingPaywallDestination(value?: string | null): string | null {
  if (typeof value !== 'string') return null;
  const destination = value.trim();
  if (!destination.startsWith('/') || destination.startsWith('//')) return null;
  return destination;
}

export function onboardingPaywallRoute(destination: string): string {
  const target = resolveOnboardingPaywallDestination(destination) ?? '/';
  return `${onboardingPaywallPath}?destination=${encodeURIComponent(target)}`;
}

export async function hasAcknowledgedOnboardingPaywall(ownerId: string): Promise<boolean> {
  if (!ownerId) return false;
  return SecureStore.getItemAsync(acknowledgedKey(ownerId))
    .then((value) => value === 'done')
    .catch(() => false);
}

export async function acknowledgeOnboardingPaywall(ownerId: string): Promise<void> {
  if (!ownerId) return;
  await SecureStore.setItemAsync(acknowledgedKey(ownerId), 'done').catch(() => undefined);
}

export async function rememberPendingOnboardingPaywall(ownerId: string, destination: string): Promise<void> {
  const target = resolveOnboardingPaywallDestination(destination);
  if (!ownerId || !target) return;
  await SecureStore.setItemAsync(pendingDestinationKey(ownerId), target).catch(() => undefined);
}

export async function readPendingOnboardingPaywall(ownerId: string): Promise<string | null> {
  if (!ownerId) return null;
  return SecureStore.getItemAsync(pendingDestinationKey(ownerId))
    .then((value) => resolveOnboardingPaywallDestination(value))
    .catch(() => null);
}

export async function clearPendingOnboardingPaywall(ownerId: string): Promise<void> {
  if (!ownerId) return;
  await SecureStore.setItemAsync(pendingDestinationKey(ownerId), '').catch(() => undefined);
}

export type FinishOnboardingInput = OnboardingPaywallEligibility & {
  destination: string;
  retry: () => Promise<unknown>;
  navigate: (destination: string) => void;
  hasAcknowledged?: (ownerId: string) => Promise<boolean>;
  rememberPending?: (ownerId: string, destination: string) => Promise<void>;
};

/**
 * Refreshes auth before the destination change and gates a first completion
 * through the paywall once without altering either destination.
 */
export async function finishOnboarding({
  destination,
  retry,
  navigate,
  hasAcknowledged = hasAcknowledgedOnboardingPaywall,
  rememberPending = rememberPendingOnboardingPaywall,
  ...eligibility
}: FinishOnboardingInput): Promise<void> {
  const target = resolveOnboardingPaywallDestination(destination) ?? '/';
  if (shouldShowOnboardingPaywall(eligibility) && eligibility.ownerId) {
    const acknowledged = await hasAcknowledged(eligibility.ownerId);
    if (!acknowledged) {
      await rememberPending(eligibility.ownerId, target);
      await retry();
      navigate(onboardingPaywallRoute(target));
      return;
    }
  }
  await retry();
  navigate(target);
}

export type ResumeOnboardingPaywallInput = {
  ownerId: string;
  requestedDestination?: string | null;
  hasAcknowledged?: (ownerId: string) => Promise<boolean>;
  readPending?: (ownerId: string) => Promise<string | null>;
};

export type OnboardingPaywallResume = { action: 'paywall' | 'redirect'; destination: string };

/** Resolves a mounted paywall route consistently across remounts and already acknowledged accounts. */
export async function resumeOnboardingPaywall({
  ownerId,
  requestedDestination,
  hasAcknowledged = hasAcknowledgedOnboardingPaywall,
  readPending = readPendingOnboardingPaywall,
}: ResumeOnboardingPaywallInput): Promise<OnboardingPaywallResume> {
  const requested = resolveOnboardingPaywallDestination(requestedDestination);
  const pending = await readPending(ownerId);
  if (await hasAcknowledged(ownerId)) {
    return { action: 'redirect', destination: requested ?? pending ?? '/' };
  }
  if (!pending) return { action: 'redirect', destination: requested ?? '/' };
  return { action: 'paywall', destination: pending };
}

export async function continuePastOnboardingPaywall(
  ownerId: string,
  destination: string | null | undefined,
  navigate: (destination: string) => void,
  acknowledge = acknowledgeOnboardingPaywall,
  clearPending = clearPendingOnboardingPaywall,
): Promise<void> {
  const target = resolveOnboardingPaywallDestination(destination) ?? '/';
  await acknowledge(ownerId);
  try {
    navigate(target);
  } finally {
    await clearPending(ownerId);
  }
}
