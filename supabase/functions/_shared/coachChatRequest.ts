import { savedWorkoutLookup } from './savedWorkoutLookup.ts';
import { CHAT_LIMITS, chatSystemPrompt, validateChatAnswer, validateChatEvidence, type ChatAnswer, type ChatEvidence } from './coachChat.ts';

export type Reservation = { kind: 'reserved' | 'running' | 'failed' | 'conflict' | 'quota' | 'deleted' | 'complete'; answer?: unknown };
export type ChatReservationInput = { ownerId: string; conversationId: string; requestId: string; fingerprint: string; message: string; evidence: ChatEvidence };
/** Reported once per model call (never for answers served from saved workouts) so adapters can record observability. */
export type ChatGenerationObservation = { ownerId: string; conversationId: string; requestId: string; system: string; input: object; output?: unknown; error?: unknown; latencySeconds: number; streamed: boolean };
export type CoachChatDependencies = {
  observe?: (observation: ChatGenerationObservation) => void;
  verify: (bearer: string) => Promise<string | null>; configured: () => boolean;
  reserve: (input: ChatReservationInput) => Promise<Reservation>;
  history: (ownerId: string, conversationId: string) => Promise<{ message: string; answer: ChatAnswer }[]>;
  complete: (ownerId: string, requestId: string, answer: ChatAnswer) => Promise<boolean>;
  fail: (ownerId: string, requestId: string) => Promise<void>;
  remove: (ownerId: string, conversationId: string) => Promise<void>;
  purge?: (ownerId: string) => Promise<void>;
  generate: (system: string, input: { message: string; evidence: ChatEvidence; history: { message: string; answer: ChatAnswer }[] }, signal: AbortSignal, onText?: (text: string) => void) => Promise<unknown>;
};
const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,apikey,content-type', 'Access-Control-Allow-Methods': 'POST,OPTIONS', 'Cache-Control': 'no-store' };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
const id = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9:_-]{1,100}$/.test(v);
async function body(request: Request): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader(); if (!reader) throw new Error('missing_body');
  let size = 0; const chunks: Uint8Array[] = [];
  try {
    while (true) { const r = await reader.read(); if (r.done) break; size += r.value.byteLength; if (size > CHAT_LIMITS.bodyBytes) { await reader.cancel(); throw new Error('body_limit'); } chunks.push(r.value); }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0; for (const c of chunks) { bytes.set(c, offset); offset += c.byteLength; }
  const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid_body');
  return parsed as Record<string, unknown>;
}
export async function chatFingerprint(value: unknown): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

export function createCoachChatHandler(deps: CoachChatDependencies): (request: Request) => Promise<Response> {
  return async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply(405, { code: 'method_not_allowed', message: 'Use a chat request.' });
    const bearer = request.headers.get('Authorization');
    if (!bearer?.startsWith('Bearer ') || bearer.length > 12000) return reply(401, { code: 'authentication_required', message: 'Sign in to use Chat.' });
    let ownerId: string | null;
    try { ownerId = await deps.verify(bearer); } catch { return reply(503, { code: 'auth_unavailable', message: 'Account verification is unavailable. Try again later.' }); }
    if (!ownerId) return reply(401, { code: 'invalid_session', message: 'Your sign-in expired. Sign in again.' });
    let input: Record<string, unknown>;
    try { input = await body(request); } catch { return reply(400, { code: 'invalid_request', message: 'This message is too large or unreadable.' }); }
    if (input.action === 'purge' && Object.keys(input).length === 1) {
      if (!deps.purge) return reply(503, { code: 'purge_unavailable', message: 'Chat cleanup is unavailable.' });
      try { await deps.purge(ownerId); return reply(200, { deleted: true }); }
      catch { return reply(503, { code: 'purge_unavailable', message: 'Reconnect to finish chat cleanup before deleting your account.' }); }
    }
    if (!id(input.conversationId)) return reply(400, { code: 'invalid_conversation', message: 'Reopen this conversation.' });
    if (input.action === 'delete') {
      if (Object.keys(input).some(k => !['action', 'conversationId'].includes(k))) return reply(400, { code: 'invalid_request', message: 'Unsupported delete request.' });
      try { await deps.remove(ownerId, input.conversationId); return reply(200, { deleted: true }); }
      catch { return reply(503, { code: 'delete_unavailable', message: 'Cloud deletion is pending. Reconnect to finish.' }); }
    }
    if (input.action !== 'send' || Object.keys(input).some(k => !['action', 'conversationId', 'requestId', 'message', 'evidence'].includes(k)) || !id(input.requestId) || typeof input.message !== 'string' || !input.message.trim() || input.message.length > CHAT_LIMITS.messageChars) return reply(400, { code: 'invalid_request', message: 'Write a message within the character limit.' });
    let evidence: ChatEvidence;
    try { evidence = validateChatEvidence(input.evidence); } catch { return reply(400, { code: 'invalid_evidence', message: 'Refresh your running data before sending again.' }); }
    if (!deps.configured()) return reply(503, { code: 'coach_not_configured', message: 'The cloud coach is not configured yet. Your runs remain available.' });
    const message = input.message.trim(); const conversationId = input.conversationId; const requestId = input.requestId;
    const lookup = savedWorkoutLookup(message, evidence);
    let prefetchedHistory: Promise<Awaited<ReturnType<CoachChatDependencies['history']>> | null> | null = null;
    let reservation: Reservation;
    try {
      const fingerprint = await chatFingerprint({ conversationId, message, evidence });
      const reserving = deps.reserve({ ownerId, conversationId, requestId, fingerprint, message, evidence });
      // Both operations are owner-scoped; generation still waits for reservation approval.
      if (!lookup) prefetchedHistory = (async () => { try { return await deps.history(ownerId, conversationId); } catch { return null; } })();
      reservation = await reserving;
    }
    catch { return reply(503, { code: 'storage_unavailable', message: 'Chat storage is unavailable. Retry this request later.' }); }
    if (reservation.kind === 'complete') {
      try { return reply(200, { requestId, answer: validateChatAnswer(reservation.answer, evidence), replayed: true }); }
      catch { return reply(502, { code: 'invalid_stored_answer', message: 'This saved reply is unavailable. Start a new message.' }); }
    }
    if (reservation.kind !== 'reserved') {
      const status = reservation.kind === 'quota' ? 429 : reservation.kind === 'deleted' ? 410 : 409;
      return reply(status, { code: `request_${reservation.kind}`, message: ({ running: 'This request is still processing. Wait, then retry it.', failed: 'This request could not finish. Send a new message to try again.', conflict: 'This request changed. Send it as a new message.', quota: 'The daily chat limit is reached. Please return tomorrow.', deleted: 'This conversation was deleted. Start a new conversation.' } as Record<string, string>)[reservation.kind] });
    }
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (request.signal.aborted) abort(); else request.signal.addEventListener('abort', abort, { once: true });
    const execute = async (onText?: (text: string) => void) => {
      try {
        const history = lookup ? [] : await prefetchedHistory;
        if (!history) throw new Error('chat_history_unavailable');
        const input = { message, evidence, history };
        const system = chatSystemPrompt(evidence.context.coach);
        const startedAt = Date.now();
        const observe = (result: { output?: unknown; error?: unknown }) => {
          try { deps.observe?.({ ownerId, conversationId, requestId, system, input, latencySeconds: (Date.now() - startedAt) / 1000, streamed: !!onText, ...result }); } catch { /* Observability must never affect the reply. */ }
        };
        let generated: unknown;
        try { generated = lookup ?? (onText ? await deps.generate(system, input, controller.signal, onText) : await deps.generate(system, input, controller.signal)); }
        catch (error) { if (!lookup) observe({ error }); throw error; }
        if (!lookup) observe({ output: generated });
        const answer = validateChatAnswer(generated, evidence);
        if (!await deps.complete(ownerId, requestId, answer)) return reply(410, { code: 'conversation_deleted', message: 'This conversation is no longer available.' });
        return reply(200, { requestId, answer, replayed: false });
      } catch {
        try { await deps.fail(ownerId, requestId); } catch { /* Never automatically repeat a paid call. */ }
        return reply(502, { code: 'coach_unavailable', message: 'The coach could not provide a verified reply. Your message is saved. You can send a new message later.' });
      } finally { request.signal.removeEventListener('abort', abort); }
    };
    if (!request.headers.get('Accept')?.includes('text/event-stream')) return execute();
    const encoder = new TextEncoder(); let closed = false;
    const stream = new ReadableStream<Uint8Array>({
      async start(output) {
        const emit = (event: unknown) => { if (!closed) output.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)); };
        try {
          const response = await execute(text => emit({ type: 'text', text }));
          const value = await response.json();
          emit(response.ok ? { type: 'answer', ...value } : { type: 'error', ...value });
        } catch { emit({ type: 'error', code: 'coach_unavailable', message: 'The reply could not finish. Please try again later.' }); }
        finally { if (!closed) { closed = true; output.close(); } }
      },
      cancel() { closed = true; controller.abort(); },
    });
    return new Response(stream, { headers: { ...headers, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' } });
  };
}
