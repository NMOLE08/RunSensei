import { SubscriptionQuotaError, VOICE_SESSION_SECONDS, type QuotaProfile } from './subscriptionQuota.ts';

export type VoiceReservation = {
  kind: 'reserved' | 'quota' | 'denied';
  reserved?: boolean;
  counted?: boolean;
  expiresInSeconds?: number;
};
export type VoiceReservationInput = { ownerId: string; sessionId: string; tier: QuotaProfile };
export type VoiceFinalizeInput = { ownerId: string; sessionId: string };
export type CoachVoiceDependencies = {
  relaySecret: string;
  verify: (bearer: string) => Promise<string | null>;
  /** Verified RevenueCat profile for the authenticated owner; never supplied by the client. */
  subscriptionTier: (ownerId: string) => Promise<QuotaProfile>;
  reserve: (input: VoiceReservationInput) => Promise<VoiceReservation>;
  finalize?: (input: VoiceFinalizeInput) => Promise<unknown>;
  sessionSeconds?: number;
};
export const COACH_VOICE_RELAY_SECRET_HEADER = 'x-coach-voice-relay-secret';
const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,apikey,content-type,x-coach-voice-relay-secret', 'Access-Control-Allow-Methods': 'POST,OPTIONS', 'Cache-Control': 'no-store' };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
const id = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9:_-]{1,100}$/.test(v);
function relaySecretMatches(expected: string | undefined, provided: string | null): boolean {
  if (typeof expected !== 'string' || !expected || typeof provided !== 'string' || !provided || expected.length !== provided.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) difference |= expected.charCodeAt(index) ^ provided.charCodeAt(index);
  return difference === 0;
}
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
function reservationKind(reservation: VoiceReservation | null | undefined): VoiceReservation['kind'] | null {
  if (reservation?.kind === 'reserved' || reservation?.kind === 'quota' || reservation?.kind === 'denied') return reservation.kind;
  if (reservation?.reserved === true) return 'reserved';
  if (reservation?.reserved === false) return 'denied';
  return null;
}

/**
 * Reserves or finalizes one live voice session for the verified owner. Only the dedicated
 * server-only relay secret can call either action, so a signed-in runner cannot create,
 * extend or settle leases directly. The relay calls reserve only after Google Cloud reports
 * a successful model setup and before it tells the client the session is ready, so failed
 * connects are never charged. The rollout-off profile skips the quota table entirely.
 */
export function createCoachVoiceHandler(deps: CoachVoiceDependencies): (request: Request) => Promise<Response> {
  return async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply(405, { code: 'method_not_allowed', message: 'Use a voice reservation.' });
    if (!relaySecretMatches(deps.relaySecret, request.headers.get(COACH_VOICE_RELAY_SECRET_HEADER))) {
      return reply(401, { code: 'relay_unauthorized', message: 'The live coach relay is not authorized.' });
    }
    const bearer = request.headers.get('Authorization');
    if (!bearer?.startsWith('Bearer ') || bearer.length > 12000) return reply(401, { code: 'authentication_required', message: 'Sign in to start a live session.' });
    let ownerId: string | null;
    try { ownerId = await deps.verify(bearer); } catch { return reply(503, { code: 'auth_unavailable', message: 'Account verification is unavailable. Try again later.' }); }
    if (!ownerId) return reply(401, { code: 'invalid_session', message: 'Your sign-in expired. Sign in again.' });
    let input: Record<string, unknown>;
    try { input = await body(request); } catch { return reply(400, { code: 'invalid_request', message: 'This reservation is unreadable.' }); }
    const action = input.action ?? 'reserve';
    if ((action !== 'reserve' && action !== 'finalize') || Object.keys(input).some(key => key !== 'sessionId' && key !== 'action') || !id(input.sessionId)) {
      return reply(400, { code: 'invalid_session_id', message: 'Start a new live session.' });
    }
    const sessionId = input.sessionId as string;
    if (action === 'finalize') {
      if (!deps.finalize) return reply(503, { code: 'storage_unavailable', message: 'Live sessions are unavailable right now. Try again shortly.' });
      try { await deps.finalize({ ownerId, sessionId }); }
      catch { return reply(503, { code: 'storage_unavailable', message: 'Live sessions are unavailable right now. Try again shortly.' }); }
      return reply(200, { finalized: true });
    }
    let tier: QuotaProfile;
    try { tier = await deps.subscriptionTier(ownerId); } catch (error) { return entitlementFailure(error); }
    const maxSeconds = deps.sessionSeconds ?? VOICE_SESSION_SECONDS;
    if (tier === 'legacy') return reply(200, { reserved: true, tier, counted: false, expiresInSeconds: maxSeconds });
    let reservation: VoiceReservation;
    try { reservation = await deps.reserve({ ownerId, sessionId, tier }); }
    catch { return reply(503, { code: 'storage_unavailable', message: 'Live sessions are unavailable right now. Try again shortly.' }); }
    const kind = reservationKind(reservation);
    if (kind === 'reserved') {
      const seconds = reservation?.expiresInSeconds;
      if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
        return reply(503, { code: 'storage_unavailable', message: 'Live sessions are unavailable right now. Try again shortly.' });
      }
      return reply(200, {
        reserved: true,
        tier,
        counted: reservation?.counted !== false,
        expiresInSeconds: Math.max(1, Math.min(Math.floor(seconds), maxSeconds)),
      });
    }
    if (kind === 'quota') return reply(429, { code: 'voice_quota_reached', message: 'Your live voice minutes for this month are used up. Text chat is still available.' });
    return reply(403, { code: 'voice_not_included', message: 'Live voice is included with Plus and Pro. Text chat is still available.' });
  };
}
