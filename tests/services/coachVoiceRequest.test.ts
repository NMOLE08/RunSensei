import { createCoachVoiceHandler, type CoachVoiceDependencies } from '../../supabase/functions/_shared/coachVoiceRequest';
import { SubscriptionQuotaError } from '../../supabase/functions/_shared/subscriptionQuota';

function deps(changes: Partial<CoachVoiceDependencies> = {}): CoachVoiceDependencies {
  return { verify: async () => 'runner-a', subscriptionTier: async () => 'pro', reserve: jest.fn(async () => ({ kind: 'reserved' as const, counted: true })), ...changes };
}
const request = (body: unknown = { sessionId: 'session_one' }, auth = true) => new Request('http://localhost/coach-voice', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer example-token' } : {}) },
  body: JSON.stringify(body),
});
const json = (res: Response) => res.json() as Promise<Record<string, unknown>>;

test('requires a verified session before touching the quota', async () => {
  expect((await createCoachVoiceHandler(deps())(request(undefined, false))).status).toBe(401);
  expect((await createCoachVoiceHandler(deps({ verify: async () => null }))(request())).status).toBe(401);
  const d = deps();
  expect((await createCoachVoiceHandler(d)(request({ sessionId: '../../root', ownerId: 'runner-b' }))).status).toBe(400);
  expect(d.reserve).not.toHaveBeenCalled();
  expect((await createCoachVoiceHandler(deps())(new Request('http://localhost/coach-voice', { method: 'GET' }))).status).toBe(405);
});
test('reserves one session for the verified owner with the five-minute bound', async () => {
  const d = deps();
  const res = await createCoachVoiceHandler(d)(request());
  expect(res.status).toBe(200);
  expect(d.reserve).toHaveBeenCalledWith({ ownerId: 'runner-a', sessionId: 'session_one', tier: 'pro' });
  expect(await json(res)).toEqual({ reserved: true, tier: 'pro', counted: true, expiresInSeconds: 300 });
});
test('skips the quota table entirely for the rollout-off legacy profile', async () => {
  const d = deps({ subscriptionTier: async () => 'legacy' });
  const res = await createCoachVoiceHandler(d)(request());
  expect(res.status).toBe(200);
  expect(d.reserve).not.toHaveBeenCalled();
  expect(await json(res)).toEqual({ reserved: true, tier: 'legacy', counted: false, expiresInSeconds: 300 });
});
test('rejects excess sessions and plans without voice', async () => {
  expect((await createCoachVoiceHandler(deps({ reserve: async () => ({ kind: 'quota' }) }))(request())).status).toBe(429);
  expect((await createCoachVoiceHandler(deps({ reserve: async () => ({ kind: 'denied' }) }))(request())).status).toBe(403);
  const quota = await createCoachVoiceHandler(deps({ reserve: async () => ({ kind: 'quota' }) }))(request());
  expect((await json(quota)).code).toBe('voice_quota_reached');
  const denied = await createCoachVoiceHandler(deps({ reserve: async () => ({ kind: 'denied' }) }))(request());
  expect((await json(denied)).code).toBe('voice_not_included');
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
});
test('does not accept a tier from the request body', async () => {
  const d = deps();
  expect((await createCoachVoiceHandler(d)(request({ sessionId: 'session_one', tier: 'pro' }))).status).toBe(400);
  expect(d.reserve).not.toHaveBeenCalled();
});
