import { SubscriptionQuotaError, VOICE_SESSION_SECONDS, type QuotaProfile } from './subscriptionQuota.ts';

export type VoiceReservation = { kind: 'reserved' | 'quota' | 'denied'; counted?: boolean };
export type VoiceReservationInput = { ownerId: string; sessionId: string; tier: QuotaProfile };
export type CoachVoiceDependencies = {
  verify: (bearer: string) => Promise<string | null>;
  /** Verified RevenueCat profile for the authenticated owner; never supplied by the client. */
  subscriptionTier: (ownerId: string) => Promise<QuotaProfile>;
  reserve: (input: VoiceReservationInput) => Promise<VoiceReservation>;
  sessionSeconds?: number;
};
const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,apikey,content-type', 'Access-Control-Allow-Methods': 'POST,OPTIONS', 'Cache-Control': 'no-store' };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
const id = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9:_-]{1,100}$/.test(v);
async function body(request: Request): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('missing_body');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 2048) { await reader.cancel(); throw new Error('body_limit'); }
      chunks.push(chunk.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid_body');
  return parsed as Record<string, unknown>;
}
function entitlementFailure(error: unknown): Response {
  const code = error instanceof SubscriptionQuotaError ? error.code : 'entitlement_unavailable';
  return reply(503, { code, message: code === 'entitlement_not_configured'
    ? 'Live voice is not configured yet. Your text chat remains available.'
    : 'Your membership could not be verified right now. Try again shortly.' });
}

/**
 * Reserves one live voice session for the verified owner. The relay calls this only after
 * Google Cloud reports a successful model setup and before it tells the client the session
 * is ready, so failed connects are never charged and no client-triggered path can start a
 * free session. The rollout-off profile skips the quota table entirely.
 */
export function createCoachVoiceHandler(deps: CoachVoiceDependencies): (request: Request) => Promise<Response> {
  return async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply(405, { code: 'method_not_allowed', message: 'Use a voice reservation.' });
    const bearer = request.headers.get('Authorization');
    if (!bearer?.startsWith('Bearer ') || bearer.length > 12000) return reply(401, { code: 'authentication_required', message: 'Sign in to start a live session.' });
    let ownerId: string | null;
    try { ownerId = await deps.verify(bearer); } catch { return reply(503, { code: 'auth_unavailable', message: 'Account verification is unavailable. Try again later.' }); }
    if (!ownerId) return reply(401, { code: 'invalid_session', message: 'Your sign-in expired. Sign in again.' });
    let input: Record<string, unknown>;
    try { input = await body(request); } catch { return reply(400, { code: 'invalid_request', message: 'This reservation is unreadable.' }); }
    if (Object.keys(input).some(key => key !== 'sessionId') || !id(input.sessionId)) return reply(400, { code: 'invalid_session_id', message: 'Start a new live session.' });
    let tier: QuotaProfile;
    try { tier = await deps.subscriptionTier(ownerId); } catch (error) { return entitlementFailure(error); }
    let reservation: VoiceReservation;
    if (tier === 'legacy') reservation = { kind: 'reserved', counted: false };
    else {
      try { reservation = await deps.reserve({ ownerId, sessionId: input.sessionId as string, tier }); }
      catch { return reply(503, { code: 'storage_unavailable', message: 'Live sessions are unavailable right now. Try again shortly.' }); }
    }
    if (reservation.kind === 'reserved') {
      return reply(200, { reserved: true, tier, counted: reservation.counted !== false, expiresInSeconds: deps.sessionSeconds ?? VOICE_SESSION_SECONDS });
    }
    if (reservation.kind === 'quota') return reply(429, { code: 'voice_quota_reached', message: 'Your live voice sessions for this month are used up. Text chat is still available.' });
    return reply(403, { code: 'voice_not_included', message: 'Live voice is included with Plus and Pro. Text chat is still available.' });
  };
}
