import { Alert, Linking } from 'react-native';
import { Button } from '@/design/components';

function httpsUrl(value: string | undefined): string | null {
  try {
    const url = new URL(value?.trim() ?? '');
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export const privacyPolicyUrl = httpsUrl(process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL);
export const accountDeletionUrl = httpsUrl(process.env.EXPO_PUBLIC_ACCOUNT_DELETION_URL);

export function openPolicyLink(url: string) {
  void Linking.openURL(url).catch(() => Alert.alert('Could not open the link', 'Try again in a moment.'));
}

export function PrivacyPolicyLink() {
  if (!privacyPolicyUrl) return null;
  return <Button label="Privacy policy" tone="quiet" onPress={() => openPolicyLink(privacyPolicyUrl)} />;
}
