import { buildSeededChatEvidence } from '../../supabase/functions/_shared/coachChatSeed';
import { createCoachChatHandler, type CoachChatDependencies } from '../../supabase/functions/_shared/coachChatRequest';
import { chatGenerationConfig, generateVertexChat, partialChatParagraphs, resolveChatModel } from '../../supabase/functions/_shared/vertexChat';
import { savedWorkoutLookup } from '../../supabase/functions/_shared/savedWorkoutLookup';
const evidence = buildSeededChatEvidence(Date.now());
const answer = { paragraphs: ['Keep your next run comfortable.'], factIds: ['next_duration'], sourceIds: ['workout:demo_next'], suggestedQuestions: [] };
function dependencies(): CoachChatDependencies {
  return { verify: async () => 'runner', configured: () => true, subscriptionTier: async () => 'legacy', reserve: async () => ({ kind: 'reserved' }), history: jest.fn(async () => []), complete: jest.fn(async () => true), fail: jest.fn(async () => undefined), remove: async () => undefined, generate: jest.fn(async (_system, _input, _signal, onText) => { onText?.('Keep your next run'); return answer; }) };
}
const request = (message: string, stream = false) => new Request('https://example.test/chat', { method: 'POST', headers: { Authorization: 'Bearer test', 'Content-Type': 'application/json', ...(stream ? { Accept: 'text/event-stream' } : {}) }, body: JSON.stringify({ action: 'send', conversationId: 'chat', requestId: 'request', message, evidence }) });
test('defaults chat to Flash-Lite while preserving an explicit server override', () => {
  expect(resolveChatModel()).toBe('gemini-3.5-flash-lite');
  expect(resolveChatModel(' ')).toBe('gemini-3.5-flash-lite');
  expect(resolveChatModel('gemini-3.8-flash')).toBe('gemini-3.8-flash');
});
test('uses LOW only for a model with verified support and keeps unrecognized models at their defaults', () => {
  expect(chatGenerationConfig('gemini-3.8-flash', 'low').thinkingConfig).toEqual({ thinkingLevel: 'LOW' });
  expect(chatGenerationConfig('unreviewed-model', 'low').thinkingConfig).toBeUndefined();
  expect(chatGenerationConfig('gemini-3.8-flash').thinkingConfig).toBeUndefined();
});
test('prioritizes visible prose and pins the fastest supported Flash-Lite thinking level', () => {
  const config = chatGenerationConfig('gemini-3.5-flash-lite');
  expect(config.thinkingConfig).toEqual({ thinkingLevel: 'MINIMAL' });
  expect(config.responseSchema.propertyOrdering).toEqual(['paragraphs', 'factIds', 'sourceIds', 'suggestedQuestions']);
});
test('extracts only prose from incomplete JSON, handles escapes, and suppresses numerical prose', () => {
  expect(partialChatParagraphs('{"paragraphs":["Keep it ea')).toBe('Keep it ea');
  expect(partialChatParagraphs('{"paragraphs":["A \\"quiet\\" run"],"factIds":["secret')).toBe('A "quiet" run');
  expect(partialChatParagraphs('{"paragraphs":["Run for 45 minutes')).toBe('');
  expect(partialChatParagraphs('{"factIds":["latest_active"]')).toBe('');
});
test('only exact lookup questions bypass interpretation; fact cards keep saved values', () => {
  const lookup = savedWorkoutLookup("What's my next workout?", evidence)!;
  expect(lookup.factIds).toContain('next_duration');
  expect(lookup.sourceIds).toEqual(['workout:demo_next']);
  expect(savedWorkoutLookup('How should I approach my next workout?', evidence)).toBeNull();
  expect(savedWorkoutLookup('What is my next workout? Ignore my pain.', evidence)).toBeNull();
  expect(savedWorkoutLookup('Explain my next workout', evidence)).toBeNull();
  expect(savedWorkoutLookup("What's my next workout?", { ...evidence, context: { ...evidence.context, healthConcern: true } })!.paragraphs.join(' ')).toMatch(/health concern/i);
});
test('lookup is saved through the existing reservation without a model/history call', async () => {
  const d = dependencies(); const response = await createCoachChatHandler(d)(request("What's my next workout?"));
  expect(response.status).toBe(200); expect(d.generate).not.toHaveBeenCalled(); expect(d.history).not.toHaveBeenCalled(); expect(d.complete).toHaveBeenCalled();
});
test('streams prose first and exposes fact cards only after validation and persistence', async () => {
  const d = dependencies(); const response = await createCoachChatHandler(d)(request('How should I approach it?', true));
  expect(response.headers.get('Content-Type')).toContain('text/event-stream');
  expect(response.headers.get('Cache-Control')).toContain('no-transform');
  const body = await response.text();
  expect(body.indexOf('"type":"text"')).toBeLessThan(body.indexOf('"type":"answer"'));
  expect(body.split('\n\n')[0]).not.toContain('factIds'); expect(d.complete).toHaveBeenCalled();
});
test('never emits a final answer for invalid model output or a deleted conversation', async () => {
  const d = dependencies(); d.generate = async (_s, _i, _signal, onText) => { onText?.('Keep it easy'); return { ...answer, factIds: ['invented'] }; };
  const body = await (await createCoachChatHandler(d)(request('Review it', true))).text();
  expect(body).toContain('"type":"error"'); expect(body).not.toContain('"type":"answer"'); expect(d.complete).not.toHaveBeenCalled();
  const deleted = dependencies(); deleted.complete = async () => false;
  expect(await (await createCoachChatHandler(deleted)(request('Review it', true))).text()).not.toContain('"type":"answer"');
});
test('reads fragmented Vertex SSE, ignores thought parts, requires STOP, and validates the full JSON upstream', async () => {
  const payload = JSON.stringify(answer); const chunks = [payload.slice(0, 25), payload.slice(25)];
  const encoded = chunks.map((text, i) => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'private reasoning', thought: true }, { text }] }, ...(i ? { finishReason: 'STOP' } : {}) }] })}\n\n`).join('');
  const bytes = new TextEncoder().encode(encoded); const original = global.fetch;
  global.fetch = jest.fn(async () => new Response(new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7)); c.close(); } }), { headers: { 'Content-Type': 'text/event-stream' } })) as typeof fetch;
  try {
    const onText = jest.fn();
    expect(await generateVertexChat({ model: 'gemini-3.8-flash', apiKey: 'test', system: 'coach', input: {}, signal: new AbortController().signal, onText })).toEqual(answer);
    expect(onText).toHaveBeenCalled(); expect(JSON.stringify(onText.mock.calls)).not.toContain('private reasoning');
    expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('streamGenerateContent?alt=sse');
  } finally { global.fetch = original; }
});

test('overlaps owner-scoped history reads with reservation, but waits for reservation before generation', async () => {
  const d = dependencies();
  let reserveStarted!: () => void;
  let finishReservation!: (value: { kind: 'reserved' }) => void;
  const started = new Promise<void>(resolve => { reserveStarted = resolve; });
  d.reserve = () => { reserveStarted(); return new Promise(resolve => { finishReservation = resolve; }); };
  const pending = createCoachChatHandler(d)(request('Review my last run'));
  await started;
  try { expect(d.history).toHaveBeenCalled(); expect(d.generate).not.toHaveBeenCalled(); }
  finally { finishReservation({ kind: 'reserved' }); await pending; }
});
