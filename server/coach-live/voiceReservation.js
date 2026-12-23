// Reserves one live voice session through the coach-voice Supabase function.
// The relay only calls this after Google Cloud reports a successful model setup and
// before it sends `ready`, so failed connects are never charged and the client cannot
// trigger an unreserved session. Every relay instance shares the same database counter.

const VOICE_FUNCTION_PATH = '/functions/v1/coach-voice';
const RESERVE_TIMEOUT_MS = 10000;
const MAX_SESSION_SECONDS = 300;

const MESSAGES = {
  voice_quota_reached: 'Your live voice sessions for this month are used up. Text chat is still available.',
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

export async function reserveVoiceSession({ baseUrl, publishableKey, token, sessionId, fetchImpl }) {
  if (typeof baseUrl !== 'string' || !baseUrl || typeof publishableKey !== 'string' || !publishableKey || typeof token !== 'string' || !token || typeof sessionId !== 'string' || !sessionId) {
    return { ok: false, message: MESSAGES.default };
  }
  const request = fetchImpl ?? globalThis.fetch;
  if (typeof request !== 'function') return { ok: false, message: MESSAGES.unreachable };
  let response;
  try {
    response = await request(baseUrl.replace(/\/$/, '') + VOICE_FUNCTION_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, apikey: publishableKey },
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
  const seconds = Number(payload?.expiresInSeconds);
  return {
    ok: true,
    seconds: Number.isFinite(seconds) && seconds > 0 ? Math.min(Math.floor(seconds), MAX_SESSION_SECONDS) : MAX_SESSION_SECONDS,
    counted: payload?.counted !== false,
  };
}
