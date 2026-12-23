import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useAuth } from '@/features/auth/AuthProvider';
import { Paywall } from '@/features/billing/Paywall';

export default function MembershipScreen() {
  const auth = useAuth();
  const ownerId = auth.status === 'ready' && auth.user ? auth.user.id : null;
  if (!ownerId) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator accessibilityLabel="Loading membership" color="#C44209" />
      </View>
    );
  }

  return (
    <Paywall
      ownerId={ownerId}
      onContinue={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/settings');
      }}
    />
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FCFAF6' },
});
