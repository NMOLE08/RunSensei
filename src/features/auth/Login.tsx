import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Reveal } from '@/design/Motion';
import { Text, TextInput } from '@/design/Text';
import { AuthButton, AuthTextButton, authFieldStyle } from './AuthForm';
import { PrivacyPolicyLink } from './PrivacyPolicyLink';
import { TrackMark, colors } from './AuthBrand';

type LoginProps = {
  busy: boolean;
  message: string | null;
  onPress: () => void;
  actionLabel?: string;
  showEmailOption?: boolean;
  onEmailModeChange?: () => void;
  onEmailSignIn?: (email: string, password: string) => Promise<boolean>;
  onForgotPassword?: () => void;
};

export default function Login({
  busy, message, onPress, actionLabel, showEmailOption, onEmailModeChange, onEmailSignIn, onForgotPassword,
}: LoginProps) {
  const [emailMode, setEmailMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailSubmitting, setEmailSubmitting] = useState(false);
  const emailAvailable = Boolean(showEmailOption && onEmailSignIn);
  const canSignIn = Boolean(email.trim() && password);

  function toggleEmailMode() {
    setEmailMode(current => !current);
    setPassword('');
    onEmailModeChange?.();
  }

  async function submitEmail() {
    if (busy || !canSignIn || !onEmailSignIn) return;
    setEmailSubmitting(true);
    try {
      if (await onEmailSignIn(email, password)) setPassword('');
    } finally {
      setEmailSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} automaticallyAdjustKeyboardInsets={emailMode}
        keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
        <View style={styles.page}>
          <Reveal style={styles.hero}>
            <TrackMark compact={emailMode} />
            <Text accessibilityRole="header" dynamicTypeRamp="title1" style={styles.heading}>Welcome to Torto</Text>
            <Text dynamicTypeRamp="body" style={styles.subtitle}>Sign in to save your runs and track your progress.</Text>
          </Reveal>
          <Reveal delay={65} style={styles.actions}>
            <AuthButton label={actionLabel ?? 'Continue with Google'} busy={busy && !emailSubmitting}
              disabled={busy && emailSubmitting} onPress={onPress} />
            {emailAvailable && !emailMode && (
              <AuthButton label="Continue with email" disabled={busy} onPress={toggleEmailMode} />
            )}
            {emailMode && (
              <View style={styles.fields}>
                <TextInput accessibilityLabel="Email address" autoCapitalize="none" autoComplete="email"
                  autoCorrect={false} editable={!busy} keyboardType="email-address" onChangeText={setEmail}
                  placeholder="Email address" placeholderTextColor={colors.muted} style={authFieldStyle.input} value={email} />
                <TextInput accessibilityLabel="Password" autoCapitalize="none" autoComplete="current-password"
                  autoCorrect={false} editable={!busy} onChangeText={setPassword} onSubmitEditing={() => { void submitEmail(); }}
                  placeholder="Password" placeholderTextColor={colors.muted} returnKeyType="go" secureTextEntry
                  style={authFieldStyle.input} value={password} />
                <View style={styles.fieldLinks}>
                  <AuthTextButton label="Hide email form" disabled={busy} onPress={toggleEmailMode} />
                  {onForgotPassword && (
                    <AuthTextButton label="Forgot password?" disabled={busy} onPress={() => {
                      setPassword('');
                      onForgotPassword();
                    }} />
                  )}
                </View>
                <AuthButton label="Sign in" busy={emailSubmitting} disabled={!canSignIn || (busy && !emailSubmitting)}
                  onPress={() => { void submitEmail(); }} filled />
              </View>
            )}
            {message && (
              <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>{message}</Text>
            )}
            {!emailMode && showEmailOption && (
              <Text dynamicTypeRamp="footnote" style={styles.privacy}>Your Google password stays with Google.</Text>
            )}
            <PrivacyPolicyLink />
          </Reveal>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.porcelain },
  scrollContent: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingVertical: 22 },
  page: { flexGrow: 1, width: '100%', maxWidth: 460, justifyContent: 'space-between' },
  hero: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 20 },
  heading: {
    marginTop: 24, maxWidth: 360, color: colors.ink, fontSize: 32, fontWeight: '700',
    lineHeight: 39, letterSpacing: Platform.select({ android: -0.7 }), textAlign: 'center',
  },
  subtitle: { marginTop: 10, maxWidth: 246, color: colors.muted, fontSize: 17, lineHeight: 23, textAlign: 'center' },
  actions: { width: '100%', marginTop: 16, gap: 10 },
  fields: { gap: 8 },
  fieldLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 16 },
  error: { alignSelf: 'center', maxWidth: 340, color: colors.error, fontSize: 15, lineHeight: 20, textAlign: 'center' },
  privacy: { alignSelf: 'center', maxWidth: 300, color: colors.muted, fontSize: 13, lineHeight: 18, textAlign: 'center' },
});
