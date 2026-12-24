import { finalizeVoiceSession, reserveVoiceSession } from '../../server/coach-live/voiceReservation';

const config = { baseUrl: 'https://example.supabase.co', publishableKey: 'publishable', relaySecret: 'relay-secret', token: 'jwt-token', sessionId: '0f1b2c3d-0000-4000-8000-000000000001' };
function reply(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}
afterEach(() => jest.restoreAllMocks());

test('posts a server-generated session id and relay secret with the runner token', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
  const fetchImpl = jest.fn(async () => reply(200, { reserved: true, tier: 'plus', counted: true, expiresInSeconds: 120 }));
  const result = await reserveVoiceSession({ ...config, fetchImpl: fetchImpl as unknown as typeof fetch });
  expect(result).toEqual({ ok: true, seconds: 120, counted: true, expiresAt: 1_120_000 });
  expect(fetchImpl.mock.calls[0][0]).toBe('https://example.supabase.co/functions/v1/coach-voice');
  const init = fetchImpl.mock.calls[0][1] as RequestInit;
  expect(init.method).toBe('POST');
  expect(init.headers).toEqual({
    'Content-Type': 'application/json',
    Authorization: 'Bearer jwt-token',
    apikey: 'publishable',
    'x-coach-voice-relay-secret': 'relay-secret',
  });
  expect(JSON.parse(init.body as string)).toEqual({ sessionId: config.sessionId });
});

test('caps the deadline by the returned time and counts reservation latency', async () => {
  let now = 2_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  const fetchImpl = jest.fn(async () => {
    now += 2_500;
    return reply(200, { reserved: true, counted: true, expiresInSeconds: 60 });
  });
  const result = await reserveVoiceSession({ ...config, fetchImpl: fetchImpl as unknown as typeof fetch });
  expect(result).toEqual({ ok: true, seconds: 60, counted: true, expiresAt: 2_060_000 });
  expect((result as { expiresAt: number }).expiresAt - now).toBe(57_500);
});

test('never extends a session past the five-minute bound', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(3_000_000);
  const fetchImpl = jest.fn(async () => reply(200, { reserved: true, counted: true, expiresInSeconds: 900 }));
  expect(await reserveVoiceSession({ ...config, fetchImpl: fetchImpl as unknown as typeof fetch })).toEqual({ ok: true, seconds: 300, counted: true, expiresAt: 3_300_000 });
});

test.each([
  ['empty object', 200, {}],
  ['not reserved', 200, { reserved: false, counted: true, expiresInSeconds: 300 }],
  ['missing counted', 200, { reserved: true, expiresInSeconds: 300 }],
  ['unreadable expires', 200, { reserved: true, counted: true, expiresInSeconds: '300' }],
  ['zero expires', 200, { reserved: true, counted: true, expiresInSeconds: 0 }],
] as const)('rejects an invalid JSON success: %s', async (_name, status, body) => {
  const fetchImpl = jest.fn(async () => reply(status, body));
  expect(await reserveVoiceSession({ ...config, fetchImpl: fetchImpl as unknown as typeof fetch }))
    .toEqual({ ok: false, message: 'The live coach could not start. Try again shortly.' });
});

test('rejects a non-JSON success instead of granting a default lease', async () => {
  const fetchImpl = jest.fn(async () => ({ ok: true, status: 200, json: async () => { throw new Error('not json'); } }) as unknown as Response);
  expect(await reserveVoiceSession({ ...config, fetchImpl: fetchImpl as unknown as typeof fetch }))
    .toEqual({ ok: false, message: 'The live coach could not start. Try again shortly.' });
});

test.each([
  [429, { code: 'voice_quota_reached' }, 'Your live voice minutes for this month are used up. Text chat is still available.'],
  [403, { code: 'voice_not_included' }, 'Live voice is included with Plus and Pro. Text chat is still available.'],
  [503, { code: 'entitlement_unavailable' }, 'Your membership could not be verified right now. Try again shortly.'],
  [503, { code: 'storage_unavailable' }, 'Live sessions are unavailable right now. Try again shortly.'],
  [401, null, 'Sign in again to talk to your coach.'],
  [404, null, 'The live coach could not start. Try again shortly.'],
] as const)('maps a %i refusal to a message the relay can show', async (status, body, message) => {
  const fetchImpl = jest.fn(async () => reply(status, body));
  expect(await reserveVoiceSession({ ...config, fetchImpl: fetchImpl as unknown as typeof fetch })).toEqual({ ok: false, message });
});

test('fails closed when the reservation cannot be reached or is not configured', async () => {
  const unreachable = jest.fn(async () => { throw new Error('network down'); });
  expect(await reserveVoiceSession({ ...config, fetchImpl: unreachable as unknown as typeof fetch })).toEqual({ ok: false, message: 'The live coach could not reach the server. Try again shortly.' });
  expect(unreachable).toHaveBeenCalledTimes(1);
  expect(await reserveVoiceSession({ ...config, token: '', fetchImpl: jest.fn() as unknown as typeof fetch })).toEqual({ ok: false, message: 'The live coach could not start. Try again shortly.' });
  expect(await reserveVoiceSession({ ...config, relaySecret: '', fetchImpl: jest.fn() as unknown as typeof fetch })).toEqual({ ok: false, message: 'The live coach could not start. Try again shortly.' });
});

test('finalizes with the same generated session id, runner token and relay secret', async () => {
  const fetchImpl = jest.fn(async () => reply(200, { finalized: true }));
  const result = await finalizeVoiceSession({ ...config, fetchImpl: fetchImpl as unknown as typeof fetch });
  expect(result).toEqual({ ok: true });
  expect(fetchImpl.mock.calls[0][0]).toBe('https://example.supabase.co/functions/v1/coach-voice');
  const init = fetchImpl.mock.calls[0][1] as RequestInit;
  expect(init.method).toBe('POST');
  expect(init.headers).toEqual({
    'Content-Type': 'application/json',
    Authorization: 'Bearer jwt-token',
    apikey: 'publishable',
    'x-coach-voice-relay-secret': 'relay-secret',
  });
  expect(JSON.parse(init.body as string)).toEqual({ action: 'finalize', sessionId: config.sessionId });
});

test('finalization fails safely without extending a lease after a network error', async () => {
  const unreachable = jest.fn(async () => { throw new Error('network down'); });
  expect(await finalizeVoiceSession({ ...config, fetchImpl: unreachable as unknown as typeof fetch })).toEqual({ ok: false });
  expect(unreachable).toHaveBeenCalledTimes(1);
  const invalidSuccess = jest.fn(async () => reply(200, {}));
  expect(await finalizeVoiceSession({ ...config, fetchImpl: invalidSuccess as unknown as typeof fetch })).toEqual({ ok: false });
  expect(await finalizeVoiceSession({ ...config, relaySecret: '', fetchImpl: jest.fn() as unknown as typeof fetch })).toEqual({ ok: false });
});
