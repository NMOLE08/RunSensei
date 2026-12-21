import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type LoginProps = {
  busy: boolean;
  message: string | null;
  onPress: () => void;
};

const colors = {
  porcelain: '#FCFAF6',
  warmWhite: '#FFFDF8',
  orange: '#F45120',
  ink: '#201F1C',
  black: '#000000',
  muted: '#65615C',
  border: '#D6D2CA',
  error: '#9B2C1F',
  white: '#FFFFFF',
} as const;

const fontFamily = Platform.select({
  ios: 'System',
  android: 'Inter',
  web: '-apple-system, BlinkMacSystemFont, system-ui, sans-serif',
  default: undefined,
});

export default function Login({ busy, message, onPress }: LoginProps) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
      >
        <View style={styles.page}>
          <View style={styles.hero}>
            <View
              style={styles.mark}
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <View style={styles.markRingOne} />
              <View style={styles.markRingTwo} />
              <View style={styles.markRingThree} />
              <View style={styles.markRingFour} />
              <View style={styles.markRingFive} />
            </View>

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
          </View>

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={busy ? 'Signing in…' : 'Continue with Google'}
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
                  {busy ? 'Signing in…' : 'Continue with Google'}
                </Text>
              </View>
            </Pressable>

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
          </View>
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
  mark: {
    width: 164,
    height: 142,
    borderRadius: 71,
    backgroundColor: colors.orange,
    transform: [{ skewX: '-13deg' }],
  },
  markRingOne: {
    position: 'absolute',
    top: 13,
    right: 13,
    bottom: 13,
    left: 13,
    borderRadius: 58,
    backgroundColor: colors.warmWhite,
  },
  markRingTwo: {
    position: 'absolute',
    top: 18,
    right: 18,
    bottom: 18,
    left: 18,
    borderRadius: 53,
    backgroundColor: colors.orange,
  },
  markRingThree: {
    position: 'absolute',
    top: 30,
    right: 30,
    bottom: 30,
    left: 30,
    borderRadius: 41,
    backgroundColor: colors.warmWhite,
  },
  markRingFour: {
    position: 'absolute',
    top: 35,
    right: 35,
    bottom: 35,
    left: 35,
    borderRadius: 36,
    backgroundColor: colors.orange,
  },
  markRingFive: {
    position: 'absolute',
    top: 48,
    right: 48,
    bottom: 48,
    left: 48,
    borderRadius: 23,
    backgroundColor: colors.porcelain,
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
