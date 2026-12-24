import { Alert, Linking, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/design/Text';

import { colors } from './AuthBrand';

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
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => openPolicyLink(privacyPolicyUrl)}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Text dynamicTypeRamp="footnote" style={styles.label}>
        Privacy policy
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    alignSelf: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 12,
  },
  pressed: {
    opacity: 0.65,
  },
  label: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
});
