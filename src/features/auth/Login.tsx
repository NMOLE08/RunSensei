import { MotionPressable, Reveal } from '@/design/Motion';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrivacyPolicyLink } from './PrivacyPolicyLink';
import { TrackMark, colors, fontFamily } from './AuthBrand';

type LoginProps = {
  busy: boolean;
  message: string | null;
  onPress: () => void;
  actionLabel?: string;
};

export default function Login({ busy, message, onPress, actionLabel }: LoginProps) {
  const buttonLabel = actionLabel ?? (busy ? 'Signing in…' : 'Continue with Google');
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
      >
        <View style={styles.page}>
          <Reveal style={styles.hero}>
            <TrackMark />

            <Text
              accessibilityRole="header"
              dynamicTypeRamp="title1"
              style={styles.heading}
            >
              Welcome to Torto
            </Text>
            <Text dynamicTypeRamp="body" style={styles.subtitle}>
              Sign in to save your runs and track your progress.
            </Text>
          </Reveal>

          <Reveal delay={65} style={styles.actions}>
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel={buttonLabel}
              accessibilityState={{ busy, disabled: busy }}
              disabled={busy}
              onPress={onPress}
              style={({ pressed }) => [
                styles.button,
                pressed && !busy && styles.buttonPressed,
              ]}
            >
              <View style={styles.buttonContent}>
                {busy ? (
                  <ActivityIndicator
                    accessible={false}
                    color={colors.black}
                    size="small"
                    style={styles.spinner}
                  />
                ) : null}
                <Text dynamicTypeRamp="headline" style={styles.buttonLabel}>
                  {buttonLabel}
                </Text>
              </View>
            </MotionPressable>

            {message ? (
              <Text
                accessibilityLiveRegion="polite"
                accessibilityRole="alert"
                dynamicTypeRamp="subheadline"
                style={styles.error}
              >
                {message}
              </Text>
            ) : null}

            <Text dynamicTypeRamp="footnote" style={styles.privacy}>
              Your Google password stays with Google.
            </Text>
            <PrivacyPolicyLink />
          </Reveal>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.porcelain,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 24,
  },
  page: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 460,
    justifyContent: 'space-between',
  },
  hero: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
  heading: {
    marginTop: 36,
    maxWidth: 360,
    color: colors.ink,
    fontFamily,
    fontSize: 32,
    fontWeight: '700',
    lineHeight: 39,
    letterSpacing: Platform.select({ android: -0.7 }),
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 12,
    maxWidth: 242,
    color: colors.muted,
    fontFamily,
    fontSize: 17,
    fontWeight: '400',
    lineHeight: 23,
    textAlign: 'center',
  },
  actions: {
    width: '100%',
    marginTop: 40,
  },
  button: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  buttonPressed: {
    opacity: 0.7,
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinner: {
    marginRight: 10,
  },
  buttonLabel: {
    flexShrink: 1,
    color: colors.black,
    fontFamily,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 22,
    textAlign: 'center',
  },
  error: {
    alignSelf: 'center',
    marginTop: 14,
    maxWidth: 340,
    color: colors.error,
    fontFamily,
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
  },
  privacy: {
    alignSelf: 'center',
    marginTop: 16,
    maxWidth: 300,
    color: colors.muted,
    fontFamily,
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
    textAlign: 'center',
  },
});
