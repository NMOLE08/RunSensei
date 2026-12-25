import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/design/Text';
import { AuthButton, AuthTextButton, authFieldStyle } from '@/features/auth/AuthForm';
import { colors } from '@/features/auth/AuthBrand';
import { useAuth } from '@/features/auth/AuthProvider';
import { createPasswordRecovery } from '@/services/auth/passwordRecovery';

type Step = 'email' | 'code' | 'password' | 'done';
const titles = {
  email: 'Reset your password',
  code: 'Check your email',
  password: 'Choose a new password',
  done: 'Password updated',
};

export default function ResetPasswordScreen() {
  const { entry } = useLocalSearchParams<{ entry?: string }>();
  const { user } = useAuth();
  return (
    <PasswordReset key={user?.id ?? 'signed-out'} accountEmail={user?.email} ownerId={user?.id}
      onExit={() => {
        if (router.canGoBack()) router.back();
        else router.replace(user ? (entry === 'settings' ? '/settings' : '/') : '/auth');
      }} />
  );
}

function PasswordReset({ accountEmail, ownerId, onExit }: {
  accountEmail?: string;
  ownerId?: string;
  onExit: () => void;
}) {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(accountEmail ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [recovery] = useState(createPasswordRecovery);
  const submitting = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (!submitting.current) void recovery.close().catch(() => undefined);
    };
  }, [recovery]);

  const address = (accountEmail ?? email).trim();
  const descriptions = {
    email: 'We’ll send a one-time code to your email address.',
    code: `If an account uses ${address}, a reset code is on its way. Enter it below.`,
    password: 'Use at least 12 characters and confirm your new password.',
    done: ownerId ? 'Use your new password the next time you sign in.' : 'You can now sign in with your new password.',
  };

  async function submit() {
    if (submitting.current) return;
    setMessage('');
    if (step === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setMessage('Enter a valid email address.');
      return;
    }
    if (step === 'code' && !/^\d{6,10}$/.test(code)) {
      setMessage('Enter the one-time code from your email.');
      return;
    }
    if (step === 'password') {
      if (!validPasswordLength(password)) {
        setMessage('Use at least 12 characters and up to 72 bytes. Some characters use more than one byte.');
        return;
      }
      if (password !== confirmation) {
        setMessage('The passwords don’t match.');
        return;
      }
    }
    submitting.current = true;
    setBusy(true);
    Keyboard.dismiss();
    try {
      if (step === 'email') {
        await recovery.sendCode(address);
        setStep('code');
      } else if (step === 'code') {
        await recovery.verifyCode(address, code, ownerId);
        setCode('');
        setStep('password');
      } else if (step === 'password') {
        await recovery.changePassword(password);
        setPassword('');
        setConfirmation('');
        setStep('done');
        void recovery.close().catch(() => undefined);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
    } finally {
      submitting.current = false;
      if (mounted.current) setBusy(false);
      else void recovery.close().catch(() => undefined);
    }
  }

  async function restart() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    await recovery.close().catch(() => undefined);
    submitting.current = false;
    if (!mounted.current) return;
    setBusy(false);
    setMessage('');
    setCode('');
    setPassword('');
    setConfirmation('');
    setStep('email');
  }

  const submitLabel = { email: 'Send reset code', code: 'Verify code', password: 'Update password', done: 'Done' };
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scroll} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
        <View style={styles.panel}>
          <View style={styles.back}>
            <AuthTextButton label={ownerId ? 'Back to settings' : 'Back to sign-in'} disabled={busy} onPress={onExit} />
          </View>
          <Text accessibilityRole="header" dynamicTypeRamp="title1" style={styles.title}>{titles[step]}</Text>
          <Text accessibilityLiveRegion="polite" style={styles.description}>{descriptions[step]}</Text>
          <View style={styles.fields}>
            {step === 'email' && (
              <TextInput accessibilityLabel="Email address" autoCapitalize="none" autoComplete="email"
                autoCorrect={false} editable={!busy && !accountEmail} keyboardType="email-address" onChangeText={setEmail}
                placeholder="Email address" placeholderTextColor={colors.muted} returnKeyType="go" style={authFieldStyle.input}
                value={accountEmail ?? email} onSubmitEditing={() => { void submit(); }} />
            )}
            {step === 'code' && (
              <TextInput accessibilityLabel="Reset code" autoComplete="one-time-code" editable={!busy}
                keyboardType="number-pad" maxLength={10} onChangeText={setCode}
                placeholder="Reset code" placeholderTextColor={colors.muted} style={authFieldStyle.input} value={code} />
            )}
            {step === 'password' && (
              <>
                <TextInput accessibilityLabel="New password" autoCapitalize="none" autoComplete="new-password"
                  autoCorrect={false} editable={!busy} onChangeText={setPassword} placeholder="New password"
                  placeholderTextColor={colors.muted} secureTextEntry style={authFieldStyle.input} value={password} />
                <TextInput accessibilityLabel="Confirm new password" autoCapitalize="none" autoComplete="new-password"
                  autoCorrect={false} editable={!busy} onChangeText={setConfirmation} placeholder="Confirm new password"
                  placeholderTextColor={colors.muted} secureTextEntry style={authFieldStyle.input} value={confirmation}
                  returnKeyType="go" onSubmitEditing={() => { void submit(); }} />
              </>
            )}
            {message ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{message}</Text> : null}
            <AuthButton label={submitLabel[step]} busy={busy} filled onPress={() => {
              if (step === 'done') onExit();
              else void submit();
            }} />
            {(step === 'code' || step === 'password') && (
              <AuthTextButton label="Request a new code" disabled={busy} onPress={() => { void restart(); }} />
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function validPasswordLength(password: string) {
  const characters = Array.from(password);
  const bytes = characters.reduce((sum, character) => {
    const point = character.codePointAt(0) ?? 0;
    if (point <= 0x7f) return sum + 1;
    if (point <= 0x7ff) return sum + 2;
    return sum + (point <= 0xffff ? 3 : 4);
  }, 0);
  return characters.length >= 12 && bytes <= 72;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.porcelain },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingVertical: 16, alignItems: 'center' },
  panel: { width: '100%', maxWidth: 460 },
  back: { alignSelf: 'flex-start', marginBottom: 36 },
  title: { color: colors.ink, fontSize: 32, fontWeight: '700', lineHeight: 39 },
  description: { color: colors.muted, fontSize: 16, lineHeight: 23, marginTop: 10 },
  fields: { gap: 12, marginTop: 26 },
  error: { color: colors.error, fontSize: 15, lineHeight: 20 },
});
