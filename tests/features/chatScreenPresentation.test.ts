import type { ReactElement, ReactNode } from 'react';
import { AppState, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import ChatScreen from '@/features/chat/ChatScreen';
import { RunHome } from '@/features/tracker/RunHome';
import { useCoachChat } from '@/features/chat/useCoachChat';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: jest.fn() },
  useRouter: () => ({ navigate: mockNavigate }),
  useIsFocused: () => true,
}));
jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: (value: unknown) => [typeof value === 'function' ? value() : value, jest.fn()],
  useRef: (current: unknown) => ({ current }),
  useEffect: (effect: () => void) => { effect(); },
}));
jest.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
jest.mock('@/features/coaches/useSelectedCoach', () => ({ useSelectedCoach: () => 'jett' }));
jest.mock('@/features/coaches/CoachRiveAnimation', () => ({ CoachRiveAnimation: 'TestCoachRive' }));
jest.mock('@/features/chat/useCoachChat', () => ({
  useCoachChat: jest.fn(() => ({
    phase: 'ready',
    evidence: null,
    active: { draft: '', messages: [] },
    consent: { enabled: true },
  })),
}));
jest.mock('@/features/tracker/CoachHomeView', () => ({ CoachHomeView: 'TestCoachHome' }));
jest.mock('@/features/tracker/TodayWorkoutCard', () => 'TestTodayWorkout');
jest.mock('@/features/chat/chatEvidence', () => ({ loadChatEvidence: jest.fn() }));
jest.mock('@/services/auth/supabase', () => ({ supabase: {} }));

type Element = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
function elements(node: ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as Element;
  return [element, ...elements(element.props.children)];
}

test('text chat displays the signed-in coach on a cream canvas', () => {
  const screen = ChatScreen();
  const render = screen.type as (props: typeof screen.props) => Element;
  const content = render(screen.props);
  const tree = elements(content);
  expect(StyleSheet.flatten(content.props.style as StyleProp<ViewStyle>).backgroundColor).toBe('#FCFAF6');
  expect(tree.map(node => node.props.children)).toEqual(expect.arrayContaining(['Text chat', ['Ask ', 'Jett']]));
  expect(tree.find(node => node.props.accessibilityLabel === 'Message your coach')?.props.placeholder)
    .toBe('Message Jett…');
  expect(useCoachChat).toHaveBeenCalledWith('owner', 'jett');
});

test('the Android Home text action opens the text chat route', () => {
  const currentState = AppState.currentState;
  const listener = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  AppState.currentState = 'active';
  try {
    const home = elements(RunHome()).find(node => node.type === 'TestCoachHome')!;
    const onMessage = home.props.onCoachMessage as (event: { nativeEvent: { message: string } }) => void;
    onMessage({ nativeEvent: { message: JSON.stringify({ type: 'text-chat' }) } });
    expect(mockNavigate).toHaveBeenCalledWith('/chat');
  } finally {
    listener.mockRestore();
    AppState.currentState = currentState;
  }
});
