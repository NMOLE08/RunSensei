import { useState } from 'react';
import Login from '@/features/auth/Login';
import { useAuth } from '@/features/auth/AuthProvider';
import { signInWithGoogle } from '@/services/auth/supabase';

export default function AuthScreen() {
  const auth = useAuth();
  const retryingConnection = auth.status === 'network_error';
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      if (!retryingConnection) await signInWithGoogle();
      await auth.retry();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Google sign-in could not be completed.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Login
      busy={busy}
      actionLabel={retryingConnection ? 'Try again' : undefined}
      message={retryingConnection ? 'Torto couldn’t connect. Check your internet connection and try again.' : message ?? auth.error}
      onPress={() => {
        void submit();
      }}
    />
  );
}
