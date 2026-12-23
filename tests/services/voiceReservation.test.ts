import { reserveVoiceSession } from '../../server/coach-live/voiceReservation';

const config = { baseUrl: 'https://example.supabase.co', publishableKey: 'publishable', token: 'jwt-token', sessionId: '0f1b2c3d-0000-4000-8000-000000000001' };
function reply(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}
test('posts a server-generated session id to the coach-voice function with the runner token', async () => {
  const fetchImpl = jest.fn(async () => reply(200, { reserved: true, tier: 'plus', counted: true, expiresInSeconds: 300 }));
  const result = await reserveVoiceSession({ ...config, fetchImpl: fetchImpl as unknown as typeof fetch });
  expect(result).toEqual({ ok: true, seconds: 300, counted: true });
  expect(fetchImpl.mock.calls[0][0]).toBe('https://example.supabase.co/functions/v1/coach-voice');
  const init = fetchImpl.mock.calls[0][1] as RequestInit;
  expect(init.method).toBe('POST');
  expect(init.headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer jwt-token', apikey: 'publishable' });
  expect(JSON.parse(init.body as string)).toEqual({ sessionId: config.sessionId });
});
test('never extends a session past the five-minute bound', async () => {
  const fetchImpl = jest.fn(async () => reply(200, { reserved: true, expiresInSeconds: 900 }));
  expect((await reserveVoiceSession({ ...config, fetchImpl: fetchImpl as unknown as typeof fetch })).seconds).toBe(300);
  const missing = jest.fn(async () => reply(200, {}));
  expect((await reserveVoiceSession({ ...config, fetchImpl: missing as unknown as typeof fetch })).seconds).toBe(300);
});
test.each([
  [429, { code: 'voice_quota_reached' }, 'Your live voice sessions for this month are used up. Text chat is still available.'],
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
  expect(await reserveVoiceSession({ ...config, token: '', fetchImpl: jest.fn() as unknown as typeof fetch })).toEqual({ ok: false, message: 'The live coach could not start. Try again shortly.' });
});
