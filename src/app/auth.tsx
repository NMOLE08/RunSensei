import { useState } from 'react';
import Login from '@/features/auth/Login';
import { useAuth } from '@/features/auth/AuthProvider';
import { signInWithGoogle } from '@/services/auth/supabase';

export default function AuthScreen() {
  const auth = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await signInWithGoogle();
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
      message={message}
      onPress={() => {
        void submit();
      }}
    />
  );
}
