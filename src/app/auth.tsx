import { useRef, useState } from 'react';
import { router } from 'expo-router';
import Login from '@/features/auth/Login';
import { useAuth } from '@/features/auth/AuthProvider';
import { signInWithGoogle, signInWithPassword } from '@/services/auth/supabase';

export default function AuthScreen() {
  const auth = useAuth();
  const retryingConnection = auth.status === 'network_error';
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const submitting = useRef(false);

  async function submit(action: () => Promise<void>, fallback: string) {
    if (submitting.current) return false;
    submitting.current = true;
    setBusy(true);
    setMessage(null);
    try {
      await action();
      await auth.retry();
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : fallback);
      return false;
    } finally {
      setBusy(false);
      submitting.current = false;
    }
  }

  return (
    <Login
      key={retryingConnection ? 'connection-retry' : 'sign-in'}
      busy={busy}
      actionLabel={retryingConnection ? 'Try again' : undefined}
      message={retryingConnection ? 'Torto couldn’t connect. Check your internet connection and try again.' : message ?? auth.error}
      showEmailOption={!retryingConnection}
      onEmailModeChange={() => setMessage(null)}
      onForgotPassword={() => router.push('/reset-password')}
      onPress={() => {
        void submit(async () => {
          if (!retryingConnection) await signInWithGoogle();
        }, 'Google sign-in could not be completed.');
      }}
      onEmailSignIn={(email, password) =>
        submit(async () => {
          await signInWithPassword(email, password);
        }, 'Email sign-in could not be completed.')
      }
    />
  );
}
