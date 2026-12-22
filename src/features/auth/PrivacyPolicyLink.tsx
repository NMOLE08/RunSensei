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

const privacySite = 'https://nmole08.github.io/RunSensei/';
export const privacyPolicyUrl = httpsUrl(process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL) ?? privacySite + 'privacy/';
export const accountDeletionUrl = httpsUrl(process.env.EXPO_PUBLIC_ACCOUNT_DELETION_URL) ?? privacySite + 'delete-account/';

export function openPolicyLink(url: string) {
  void Linking.openURL(url).catch(() => Alert.alert('Could not open the link', 'Try again in a moment.'));
}

export function PrivacyPolicyLink() {
  return <Button label="Privacy policy" tone="quiet" onPress={() => openPolicyLink(privacyPolicyUrl)} />;
}
