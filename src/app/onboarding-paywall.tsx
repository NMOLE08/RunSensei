import { useEffect, useRef, useState, type ComponentType } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  continuePastOnboardingPaywall,
  resumeOnboardingPaywall,
} from '@/features/paywall/onboardingPaywall';

type PaywallProps = { ownerId: string; onContinue: () => void };

// The billing module owns Paywall.tsx and its default export contract.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Paywall = (require('../features/billing/Paywall') as { default: ComponentType<PaywallProps> }).default;

export default function OnboardingPaywallRoute() {
  const auth = useAuth();
  const params = useLocalSearchParams<{ destination?: string }>();
  const ownerId = auth.status === 'ready' && auth.user ? auth.user.id : null;
  const requested = typeof params.destination === 'string' ? params.destination : null;
  const [view, setView] = useState<{ ownerId: string; requested: string | null; destination: string } | null>(null);
  const continuing = useRef(false);

  useEffect(() => {
    if (!ownerId) return;
    let active = true;
    void resumeOnboardingPaywall({ ownerId, requestedDestination: requested })
      .then((result) => {
        if (!active) return;
        if (result.action === 'redirect') {
          router.replace(result.destination as Href);
          return;
        }
        setView({ ownerId, requested, destination: result.destination });
      })
      .catch(() => {
        if (active) router.replace((requested ?? '/') as Href);
      });
    return () => {
      active = false;
    };
  }, [ownerId, requested]);

  if (
    auth.status !== 'ready' ||
    !ownerId ||
    !view ||
    view.ownerId !== ownerId ||
    view.requested !== requested
  ) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator accessibilityLabel="Opening your membership" color="#C44209" />
      </View>
    );
  }

  const onContinue = () => {
    if (continuing.current) return;
    continuing.current = true;
    void continuePastOnboardingPaywall(ownerId, view.destination, (destination) => {
      router.replace(destination as Href);
    })
      .catch(() => undefined)
      .finally(() => {
        continuing.current = false;
      });
  };

  return <Paywall ownerId={ownerId} onContinue={onContinue} />;
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FCFAF6' },
});
