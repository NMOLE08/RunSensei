import { sendCoachChat } from '../../src/features/chat/chatClient';
import { buildSeededChatEvidence } from '../../supabase/functions/_shared/coachChatSeed';
const mockFetch = jest.fn();
jest.mock('expo/fetch', () => ({ fetch: (...args: unknown[]) => mockFetch(...args) }));
jest.mock('../../src/services/auth/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'runner' }, access_token: 'private-test-token' } } }) } } }));
const evidence = buildSeededChatEvidence(Date.now());
const input = { conversationId: 'conversation', requestId: 'request', message: 'Review my last run', evidence };
const answer = { paragraphs: ['Keep it easy.'], factIds: ['latest_active'], sourceIds: ['run:demo_latest'], suggestedQuestions: [] };
const controller = () => new AbortController().signal;
const stream = (events: unknown[]) => new Response(events.map(event => `data: ${JSON.stringify(event)}\n\n`).join(''), { headers: { 'Content-Type': 'text/event-stream' } });
afterEach(() => mockFetch.mockReset());
test('shows transient prose and validates final cards before returning an answer', async () => {
  mockFetch.mockResolvedValue(stream([{ type: 'text', text: 'Keep it' }, { type: 'answer', requestId: 'request', answer }]));
  const onText = jest.fn(); expect(await sendCoachChat('runner', input, controller(), onText)).toEqual(answer);
  expect(onText).toHaveBeenCalledWith('Keep it'); expect(mockFetch.mock.calls[0][1].headers.Accept).toBe('text/event-stream');
});
test('old JSON deployments remain compatible with the streaming app', async () => {
  mockFetch.mockResolvedValue(Response.json({ requestId: 'request', answer }));
  expect(await sendCoachChat('runner', input, controller(), jest.fn())).toEqual(answer);
});
test('rejects unverified final cards, mismatched requests, stream errors and interrupted replies', async () => {
  for (const events of [
    [{ type: 'answer', requestId: 'request', answer: { ...answer, factIds: ['invented'] } }],
    [{ type: 'answer', requestId: 'another', answer }],
    [{ type: 'error', message: 'The reply failed.', code: 'coach_unavailable' }],
    [{ type: 'text', text: 'An unfinished thought' }],
  ]) {
    mockFetch.mockResolvedValue(stream(events)); await expect(sendCoachChat('runner', input, controller(), jest.fn())).rejects.toThrow();
  }
});
test('does not display numerical prose from a stream', async () => {
  mockFetch.mockResolvedValue(stream([{ type: 'text', text: 'Run 45 minutes' }, { type: 'answer', requestId: 'request', answer }]));
  const onText = jest.fn(); await sendCoachChat('runner', input, controller(), onText); expect(onText).not.toHaveBeenCalled();
});
