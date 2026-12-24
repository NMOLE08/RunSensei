import { COACH_VOICE_RELAY_SECRET_HEADER, createCoachVoiceHandler, type CoachVoiceDependencies } from '../../supabase/functions/_shared/coachVoiceRequest';
import { SubscriptionQuotaError } from '../../supabase/functions/_shared/subscriptionQuota';

function deps(changes: Partial<CoachVoiceDependencies> = {}): CoachVoiceDependencies {
  return {
    relaySecret: 'relay-secret',
    verify: async () => 'runner-a',
    subscriptionTier: jest.fn(async () => 'pro' as const),
    reserve: jest.fn(async () => ({ kind: 'reserved' as const, counted: true, expiresInSeconds: 180 })),
    finalize: jest.fn(async () => undefined),
    ...changes,
  };
}
const request = (body: unknown = { sessionId: 'session_one' }, auth = true, secret: string | null = 'relay-secret') => new Request('http://localhost/coach-voice', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    ...(auth ? { Authorization: 'Bearer example-token' } : {}),
    ...(secret === null ? {} : { [COACH_VOICE_RELAY_SECRET_HEADER]: secret }),
  },
  body: JSON.stringify(body),
});
const json = (res: Response) => res.json() as Promise<Record<string, unknown>>;

test('requires the dedicated relay secret and a verified session before touching the quota', async () => {
  const d = deps();
  const handler = createCoachVoiceHandler(d);
  expect((await handler(request(undefined, true, null))).status).toBe(401);
  expect((await handler(request(undefined, true, 'wrong-secret'))).status).toBe(401);
  expect((await createCoachVoiceHandler(deps({ relaySecret: '' }))(request())).status).toBe(401);
  expect((await handler(request(undefined, false))).status).toBe(401);
  expect((await createCoachVoiceHandler(deps({ verify: async () => null }))(request())).status).toBe(401);
  expect((await createCoachVoiceHandler(deps())(request({ sessionId: '../../root', ownerId: 'runner-b' }))).status).toBe(400);
  expect(d.reserve).not.toHaveBeenCalled();
  expect((await createCoachVoiceHandler(deps())(new Request('http://localhost/coach-voice', { method: 'GET' }))).status).toBe(405);
});

test('reserves one session for the verified owner with the returned bounded lease', async () => {
  const d = deps();
  const res = await createCoachVoiceHandler(d)(request());
  expect(res.status).toBe(200);
  expect(d.reserve).toHaveBeenCalledWith({ ownerId: 'runner-a', sessionId: 'session_one', tier: 'pro' });
  expect(await json(res)).toEqual({ reserved: true, tier: 'pro', counted: true, expiresInSeconds: 180 });
});

test('keeps the five-minute cap even if the database returns a longer lease', async () => {
  const d = deps({ reserve: async () => ({ kind: 'reserved', counted: true, expiresInSeconds: 900 }) });
  expect(await json(await createCoachVoiceHandler(d)(request()))).toEqual({ reserved: true, tier: 'pro', counted: true, expiresInSeconds: 300 });
});

test('skips the quota table entirely for the rollout-off legacy profile', async () => {
  const d = deps({ subscriptionTier: async () => 'legacy' });
  const res = await createCoachVoiceHandler(d)(request());
  expect(res.status).toBe(200);
  expect(d.reserve).not.toHaveBeenCalled();
  expect(await json(res)).toEqual({ reserved: true, tier: 'legacy', counted: false, expiresInSeconds: 300 });
});

test('rejects excess minutes and plans without voice', async () => {
  expect((await createCoachVoiceHandler(deps({ reserve: async () => ({ kind: 'quota' }) }))(request())).status).toBe(429);
  expect((await createCoachVoiceHandler(deps({ reserve: async () => ({ kind: 'denied' }) }))(request())).status).toBe(403);
  const quota = await createCoachVoiceHandler(deps({ reserve: async () => ({ kind: 'quota' }) }))(request());
  expect((await json(quota)).code).toBe('voice_quota_reached');
  const denied = await createCoachVoiceHandler(deps({ reserve: async () => ({ kind: 'denied' }) }))(request());
  expect((await json(denied)).code).toBe('voice_not_included');
});

test('finalizes a session only through the relay secret with the verified owner', async () => {
  const d = deps();
  const res = await createCoachVoiceHandler(d)(request({ action: 'finalize', sessionId: 'session_one' }));
  expect(res.status).toBe(200);
  expect(await json(res)).toEqual({ finalized: true });
  expect(d.finalize).toHaveBeenCalledWith({ ownerId: 'runner-a', sessionId: 'session_one' });
  expect(d.subscriptionTier).not.toHaveBeenCalled();
  expect(d.reserve).not.toHaveBeenCalled();
  expect((await createCoachVoiceHandler(d)(request({ action: 'finalize', sessionId: 'session_one' }, true, null))).status).toBe(401);
  expect((await createCoachVoiceHandler(d)(request({ action: 'finalize', sessionId: 'session_one' }, false))).status).toBe(401);
  expect((await createCoachVoiceHandler(deps())(request({ action: 'finalize', sessionId: 'session_one', tier: 'pro' }))).status).toBe(400);
});

test('reports finalize storage failures without losing idempotency', async () => {
  const missing = deps({ finalize: undefined });
  expect((await createCoachVoiceHandler(missing)(request({ action: 'finalize', sessionId: 'session_one' }))).status).toBe(503);
  const failing = deps({ finalize: async () => { throw new Error('database unavailable'); } });
  const res = await createCoachVoiceHandler(failing)(request({ action: 'finalize', sessionId: 'session_one' }));
  expect(res.status).toBe(503);
  expect((await json(res)).code).toBe('storage_unavailable');
});

test('never reserves when the entitlement read fails or storage is unavailable', async () => {
  const transient = deps({ subscriptionTier: async () => { throw new SubscriptionQuotaError('entitlement_unavailable', 'down'); } });
  const res = await createCoachVoiceHandler(transient)(request());
  expect(res.status).toBe(503);
  expect((await json(res)).code).toBe('entitlement_unavailable');
  expect(transient.reserve).not.toHaveBeenCalled();

  const missing = deps({ subscriptionTier: async () => { throw new SubscriptionQuotaError('entitlement_not_configured', 'unset'); } });
  expect((await json(await createCoachVoiceHandler(missing)(request()))).code).toBe('entitlement_not_configured');

  const storage = deps({ reserve: async () => { throw new Error('database unavailable'); } });
  const stored = await createCoachVoiceHandler(storage)(request());
  expect(stored.status).toBe(503);
  expect((await json(stored)).code).toBe('storage_unavailable');

  const malformed = deps({ reserve: async () => ({ kind: 'reserved', counted: true }) });
  expect((await createCoachVoiceHandler(malformed)(request())).status).toBe(503);
});

test('does not accept a tier from the request body', async () => {
  const d = deps();
  expect((await createCoachVoiceHandler(d)(request({ sessionId: 'session_one', tier: 'pro' }))).status).toBe(400);
  expect(d.reserve).not.toHaveBeenCalled();
});
