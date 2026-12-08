import { createClient } from '@supabase/supabase-js';
import { compactHistory, summarizeEvidence } from '../../chatSummary';
import { createChatRedis } from '../../redisTransport';
import { createCoachChatHandler, type CoachChatDependencies } from '../../../../../supabase/functions/_shared/coachChatRequest';

type History = Awaited<ReturnType<CoachChatDependencies['history']>>;
type Entry = { conversation: string; history: History; summary: ReturnType<typeof summarizeEvidence>; revision: string };

const stringList = { type: 'ARRAY', items: { type: 'STRING' } };

export async function POST(request: Request): Promise<Response> {
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const vertexKey = process.env.VERTEX_API_KEY;
  const model = process.env.VERTEX_CHAT_MODEL;
  if (!url || !anonKey || !serviceRole || !vertexKey || !model) {
    return Response.json({ code: 'coach_not_configured', message: 'The Expo chat backend is not configured yet.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  const startedAt = performance.now();
  const redis = createChatRedis(process.env.UPSTASH_REDIS_REST_URL, process.env.UPSTASH_REDIS_REST_TOKEN);
  const cache = process.env.CHAT_REDIS_ENABLED === 'false' ? null : redis;
  const timings = new Map<string, number>();
  const timed = async <T,>(name: string, task: () => PromiseLike<T> | T): Promise<T> => {
    const start = performance.now();
    try { return await task(); }
    finally { timings.set(name, (timings.get(name) ?? 0) + performance.now() - start); }
  };
  const keyFor = (owner: string) => `torto:coach-chat:v1:${owner}`;
  const clear = async (owner: string) => {
    if (redis) await timed('redis', () => redis.clear(keyFor(owner))).catch(() => undefined);
  };
  let cacheStatus = 'bypass';
  let snapshot: { raw: string | null; conversation: string; entry: Entry | null } | null = null;
  let pending: { message: string; history: History; summary: Entry['summary'] } | null = null;
  const admin = createClient(url, serviceRole, { auth: { persistSession: false } });
  const handler = createCoachChatHandler({
    configured: () => true,
    verify: async authorization => {
      const client = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
      const { data, error } = await timed('auth', () => client.auth.getUser());
      return error ? null : data.user?.id ?? null;
    },
    reserve: async input => {
      const { data, error } = await timed('reserve', () => admin.rpc('reserve_coach_chat', { p_owner: input.ownerId, p_conversation: input.conversationId, p_request: input.requestId, p_fingerprint: input.fingerprint, p_message: input.message, p_evidence: input.evidence }));
      if (error) throw new Error('chat_storage_unavailable');
      return data;
    },
    history: async (owner, conversation) => {
      if (cache) {
        try {
          const raw = await timed('redis', () => cache.get(keyFor(owner)));
          let entry: Entry | null = null;
          if (raw?.startsWith('{')) entry = JSON.parse(raw) as Entry;
          if (entry?.conversation !== conversation || !Array.isArray(entry.history) || entry.history.length > 8 || !entry.summary) entry = null;
          snapshot = { raw, conversation, entry };
          cacheStatus = entry ? 'hit' : 'miss';
          if (entry) return entry.history;
        } catch { cacheStatus = 'fallback'; }
      }
      const { data, error } = await timed('db-history', () => admin.from('coach_chat_requests').select('message,answer').eq('user_id', owner).eq('conversation_id', conversation).eq('state', 'complete').order('created_at', { ascending: false }).limit(8));
      if (error) throw new Error('chat_history_unavailable');
      return compactHistory((data ?? []).reverse());
    },
    complete: async (owner, request, answer) => {
      // Deletion changes pending request state to cancelled, preventing late writes.
      const { data, error } = await timed('save', () => admin.from('coach_chat_requests').update({ state: 'complete', answer }).eq('user_id', owner).eq('request_id', request).eq('state', 'running').select('request_id'));
      if (error) throw new Error('chat_storage_unavailable');
      if (data?.length !== 1) return false;
      const previous = snapshot;
      const current = pending;
      if (cache && previous && current) {
        const entry: Entry = {
          conversation: previous.conversation,
          history: compactHistory([...current.history, { message: current.message, answer }]),
          summary: current.summary,
          revision: request,
        };
        try {
          const updated = await timed('redis', () => cache.cas(keyFor(owner), previous.raw, JSON.stringify(entry)));
          if (!updated) await clear(owner);
        } catch { /* The reply is already saved. Cache entries expire shortly. */ }
      }
      return true;
    },
    fail: async (owner, request) => { const { error } = await admin.from('coach_chat_requests').update({ state: 'failed' }).eq('user_id', owner).eq('request_id', request).eq('state', 'running'); if (error) throw new Error('chat_storage_unavailable'); },
    remove: async (owner, conversation) => { const { error } = await admin.rpc('delete_coach_chat', { p_owner: owner, p_conversation: conversation }); if (error) throw new Error('chat_delete_unavailable'); await clear(owner); },
    purge: async owner => { const { error } = await admin.rpc('purge_coach_chat', { p_owner: owner }); if (error) throw new Error('chat_delete_unavailable'); await clear(owner); },
    generate: async (system, input, signal) => {
      if (!/^[a-zA-Z0-9._-]+$/.test(model)) throw new Error('invalid_model_configuration');
      const latestSummary = summarizeEvidence(input.evidence);
      const cachedSummary = snapshot?.entry?.summary;
      const summary = cachedSummary && JSON.stringify(cachedSummary) === JSON.stringify(latestSummary) ? cachedSummary : latestSummary;
      pending = { summary, message: input.message, history: compactHistory(input.history) };
      const detailed = /\d|\b(history|historical|earlier|older|month|year|previous weeks|first|all time|splits?|pain)\b/i.test(input.message);
      const promptData = {
        message: input.message,
        evidence: detailed ? input.evidence : { ...summary, sources: input.evidence.sources },
        history: pending.history,
      };
      return timed('vertex', async () => {
        const response = await fetch(`https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': vertexKey },
          signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: JSON.stringify(promptData) }] }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 3000,
              responseMimeType: 'application/json',
              responseSchema: {
                type: 'OBJECT',
                required: ['paragraphs', 'factIds', 'sourceIds', 'suggestedQuestions'],
                properties: { paragraphs: stringList, factIds: stringList, sourceIds: stringList, suggestedQuestions: stringList },
              },
            },
          }),
        });
        if (!response.ok) throw new Error('vertex_unavailable');
        const result = await response.json();
        const candidate = result.candidates?.[0];
        if (candidate?.finishReason !== 'STOP') throw new Error('incomplete_response');
        return JSON.parse(candidate.content.parts.filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join(''));
      });
    },
  });
  const response = await handler(request);
  const headers = new Headers(response.headers);
  headers.set('Server-Timing', [
    `expo-chat;dur=${Math.round(performance.now() - startedAt)}`,
    `cache-${cacheStatus}`,
    ...Array.from(timings, ([name, duration]) => `${name};dur=${Math.round(duration)}`),
  ].join(', '));
  return new Response(response.body, { status: response.status, headers });
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization,apikey,content-type',
    'Access-Control-Allow-Methods': 'POST,OPTIONS',
  } });
}
