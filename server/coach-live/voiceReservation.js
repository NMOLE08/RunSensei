// Reserves and finalizes one live voice session through the coach-voice Supabase function.
// The relay only reserves after Google Cloud reports a successful model setup and before
// it sends `ready`, so failed connects are never charged and the client cannot trigger an
// unreserved session. Reservation returns a minutes lease; finalization settles the elapsed
// database time and is idempotent for the same server-generated session id.

const VOICE_FUNCTION_PATH = '/functions/v1/coach-voice';
const RESERVE_TIMEOUT_MS = 10000;
const FINALIZE_TIMEOUT_MS = 10000;
const MAX_SESSION_SECONDS = 300;
export const RELAY_SECRET_HEADER = 'x-coach-voice-relay-secret';

const MESSAGES = {
  voice_quota_reached: 'Your live voice minutes for this month are used up. Text chat is still available.',
  voice_not_included: 'Live voice is included with Plus and Pro. Text chat is still available.',
  entitlement_unavailable: 'Your membership could not be verified right now. Try again shortly.',
  entitlement_not_configured: 'Live voice is not configured yet. Text chat is still available.',
  storage_unavailable: 'Live sessions are unavailable right now. Try again shortly.',
  authentication_required: 'Sign in again to talk to your coach.',
  invalid_session: 'Sign in again to talk to your coach.',
  auth_unavailable: 'Account verification is unavailable. Try again later.',
  unreachable: 'The live coach could not reach the server. Try again shortly.',
  default: 'The live coach could not start. Try again shortly.',
};

function statusMessage(status) {
  if (status === 401) return MESSAGES.authentication_required;
  if (status === 429) return MESSAGES.voice_quota_reached;
  if (status === 503) return MESSAGES.storage_unavailable;
  return MESSAGES.default;
}

function validConfig({ baseUrl, publishableKey, relaySecret, token, sessionId }) {
  return typeof baseUrl === 'string' && !!baseUrl
    && typeof publishableKey === 'string' && !!publishableKey
    && typeof relaySecret === 'string' && !!relaySecret
    && typeof token === 'string' && !!token
    && typeof sessionId === 'string' && !!sessionId;
}

function requestHeaders(publishableKey, relaySecret, token) {
  return {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + token,
    apikey: publishableKey,
    [RELAY_SECRET_HEADER]: relaySecret,
  };
}

export async function reserveVoiceSession({ baseUrl, publishableKey, relaySecret, token, sessionId, fetchImpl }) {
  if (!validConfig({ baseUrl, publishableKey, relaySecret, token, sessionId })) {
    return { ok: false, message: MESSAGES.default };
  }
  const request = fetchImpl ?? globalThis.fetch;
  if (typeof request !== 'function') return { ok: false, message: MESSAGES.unreachable };
  const requestedAt = Date.now();
  let response;
  try {
    response = await request(baseUrl.replace(/\/$/, '') + VOICE_FUNCTION_PATH, {
      method: 'POST',
      headers: requestHeaders(publishableKey, relaySecret, token),
      body: JSON.stringify({ sessionId }),
      signal: AbortSignal.timeout(RESERVE_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, message: MESSAGES.unreachable };
  }
  let payload = null;
  try { payload = await response.json(); } catch { payload = null; }
  const code = payload && typeof payload.code === 'string' ? payload.code : null;
  if (!response.ok) return { ok: false, message: MESSAGES[code] ?? statusMessage(response.status) };
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return { ok: false, message: MESSAGES.default };
  if (payload.reserved !== true || typeof payload.counted !== 'boolean') return { ok: false, message: MESSAGES.default };
  const rawSeconds = payload.expiresInSeconds;
  if (typeof rawSeconds !== 'number' || !Number.isFinite(rawSeconds) || rawSeconds <= 0) return { ok: false, message: MESSAGES.default };
  const seconds = Math.min(Math.floor(rawSeconds), MAX_SESSION_SECONDS);
  if (seconds <= 0) return { ok: false, message: MESSAGES.default };
  return {
    ok: true,
    seconds,
    counted: payload.counted,
    expiresAt: requestedAt + seconds * 1000,
  };
}

export async function finalizeVoiceSession({ baseUrl, publishableKey, relaySecret, token, sessionId, fetchImpl }) {
  if (!validConfig({ baseUrl, publishableKey, relaySecret, token, sessionId })) return { ok: false };
  const request = fetchImpl ?? globalThis.fetch;
  if (typeof request !== 'function') return { ok: false };
  let response;
  try {
    response = await request(baseUrl.replace(/\/$/, '') + VOICE_FUNCTION_PATH, {
      method: 'POST',
      headers: requestHeaders(publishableKey, relaySecret, token),
      body: JSON.stringify({ action: 'finalize', sessionId }),
      signal: AbortSignal.timeout(FINALIZE_TIMEOUT_MS),
    });
  } catch {
    return { ok: false };
  }
  let payload = null;
  try { payload = await response.json(); } catch { payload = null; }
  if (!response.ok || !payload || typeof payload !== 'object' || Array.isArray(payload) || payload.finalized !== true) {
    return { ok: false };
  }
  return { ok: true };
}
