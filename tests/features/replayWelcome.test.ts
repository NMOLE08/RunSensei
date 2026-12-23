import { router } from 'expo-router';
import ReplayWelcomeScreen from '@/app/replay-welcome';

jest.mock('expo-router', () => ({
  router: { canGoBack: jest.fn(), back: jest.fn(), replace: jest.fn() },
}));
jest.mock('@/features/auth/WelcomeScreen', () => ({ WelcomeScreen: () => null }));

it('opens a preview with no profile save handler and exits back to Settings', () => {
  jest.mocked(router.canGoBack).mockReturnValue(true);
  const { props } = ReplayWelcomeScreen();
  expect(props.onSave).toBeUndefined();
  props.onExit();
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('returns to Settings even when opened without a navigation history', () => {
  jest.mocked(router.canGoBack).mockReturnValue(false);
  ReplayWelcomeScreen().props.onExit();
  expect(router.replace).toHaveBeenCalledWith('/settings');
});
