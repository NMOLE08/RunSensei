import { resolveChatEndpoint } from '../../src/config/coachChat';

test('uses the configured Supabase function by default', () => {
  expect(resolveChatEndpoint(undefined, 'https://another-project.supabase.co/')).toEqual({
    endpoint: 'https://another-project.supabase.co/functions/v1/coach-chat', localTest: false,
  });
});

test('only a loopback HTTP override marks independent local database testing', () => {
  expect(resolveChatEndpoint('http://127.0.0.1:8787/coach-chat', 'https://unused.supabase.co').localTest).toBe(true);
  expect(resolveChatEndpoint('https://custom.example/coach-chat', 'https://unused.supabase.co').localTest).toBe(false);
  expect(() => resolveChatEndpoint('http://public.example/coach-chat', 'https://unused.supabase.co')).toThrow('secure');
});
