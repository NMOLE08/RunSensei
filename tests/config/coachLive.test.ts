import { resolveCoachLiveUrl } from '@/config/coachLive';

test('released builds use text coaching when the live relay is missing or invalid', () => {
  for (const value of [undefined, '', 'invalid', 'https://coach.example/live', 'ws://localhost:4798/live', 'wss://coach.example/health', 'wss://user:pass@coach.example/live']) {
    expect(resolveCoachLiveUrl(value, false)).toBeNull();
  }
});

test('accepts a secure live relay in production and loopback only in development', () => {
  expect(resolveCoachLiveUrl('wss://coach.example/live', false)).toBe('wss://coach.example/live');
  expect(resolveCoachLiveUrl(undefined, true)).toBe('ws://127.0.0.1:4798/live');
  expect(resolveCoachLiveUrl('ws://coach.example/live', true)).toBeNull();
});
