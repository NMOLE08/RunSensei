import { finishFirstWelcome } from '@/application/firstWelcome';
import { useAuth } from '@/features/auth/AuthProvider';
import { WelcomeScreen } from '@/features/auth/WelcomeScreen';

export default function Welcome() {
  const { user } = useAuth();
  if (!user) return null;
  return <WelcomeScreen key={user.id} onSave={name => finishFirstWelcome(user.id, name)} />;
}
