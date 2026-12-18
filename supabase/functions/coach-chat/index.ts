// Production Supabase adapter. Local-only development tools live in server/chat/.
// eslint-disable-next-line import/no-unresolved
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
// eslint-disable-next-line import/no-unresolved
import { PostHog } from 'npm:posthog-node@6';
import { generateVertexChat, resolveChatModel, type VertexUsage } from '../_shared/vertexChat.ts';
import { createCoachChatHandler } from '../_shared/coachChatRequest.ts';

const posthogToken = Deno.env.get('POSTHOG_PROJECT_TOKEN');
if (!posthogToken && !Deno.env.get('DENO_DEPLOYMENT_ID')) console.warn('POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_PROJECT_TOKEN is configured');
// Edge invocations are short-lived, so send each AI event right away (flushAt: 1) instead of batching.
const posthog = posthogToken ? new PostHog(posthogToken, { host: Deno.env.get('POSTHOG_HOST'), flushAt: 1, flushInterval: 0 }) : null;
// Token usage is reported by the model transport; pair it with the request's input object.
const usageByInput = new WeakMap<object, VertexUsage>();

const url = Deno.env.get('SUPABASE_URL') ?? '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
const handler = createCoachChatHandler({
  observe: o => {
    if (!posthog) return;
    const usage = usageByInput.get(o.input);
    const output = o.output === undefined ? undefined : [{ role: 'assistant', content: JSON.stringify(o.output) }];
    posthog.captureAi({
      distinctId: o.ownerId,
      event: '$ai_generation',
      properties: {
        $ai_trace_id: o.requestId, // one trace per chat turn
        $ai_session_id: o.conversationId, // one session per conversation
        $ai_span_name: 'coach_chat_reply',
        $ai_model: resolveChatModel(Deno.env.get('VERTEX_CHAT_MODEL')),
        $ai_provider: 'gemini',
        $ai_input: [{ role: 'system', content: o.system }, { role: 'user', content: JSON.stringify(o.input) }],
        $ai_output_choices: output,
        $ai_input_tokens: usage?.promptTokenCount,
        $ai_output_tokens: usage?.candidatesTokenCount === undefined && usage?.thoughtsTokenCount === undefined ? undefined : (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
        $ai_cache_read_input_tokens: usage?.cachedContentTokenCount,
        $ai_latency: o.latencySeconds,
        $ai_stream: o.streamed,
        $ai_temperature: 0.2,
        $ai_max_tokens: 3000,
        $ai_base_url: 'https://aiplatform.googleapis.com/v1',
        $ai_is_error: o.error !== undefined,
        $ai_error: o.error === undefined ? undefined : (o.error instanceof Error ? o.error.message : 'generation_failed'),
      },
    });
    // Deliver in the background so the reply never waits on PostHog.
    const sent = posthog.flush().catch(() => undefined);
    (globalThis as { EdgeRuntime?: { waitUntil(promise: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(sent);
  },
  configured: () => !!Deno.env.get('VERTEX_API_KEY'),
  verify: async authorization => {
    const client = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
    const { data, error } = await client.auth.getUser(); return error ? null : data.user?.id ?? null;
  },
  reserve: async input => {
    const { data, error } = await admin.rpc('reserve_coach_chat', { p_owner: input.ownerId, p_conversation: input.conversationId, p_request: input.requestId, p_fingerprint: input.fingerprint, p_message: input.message, p_evidence: input.evidence });
    if (error) throw new Error('chat_storage_unavailable'); return data;
  },
  history: async (owner, conversation) => {
    const { data, error } = await admin.from('coach_chat_requests').select('message,answer').eq('user_id', owner).eq('conversation_id', conversation).eq('state', 'complete').order('created_at', { ascending: false }).limit(8);
    if (error) throw new Error('chat_history_unavailable'); return (data ?? []).reverse();
  },
  complete: async (owner, request, answer) => {
    // Deletion changes pending request state to cancelled, preventing late writes.
    const { data, error } = await admin.from('coach_chat_requests').update({ state: 'complete', answer }).eq('user_id', owner).eq('request_id', request).eq('state', 'running').select('request_id');
    if (error) throw new Error('chat_storage_unavailable'); return data?.length === 1;
  },
  fail: async (owner, request) => { const { error } = await admin.from('coach_chat_requests').update({ state: 'failed' }).eq('user_id', owner).eq('request_id', request).eq('state', 'running'); if (error) throw new Error('chat_storage_unavailable'); },
  remove: async (owner, conversation) => { const { error } = await admin.rpc('delete_coach_chat', { p_owner: owner, p_conversation: conversation }); if (error) throw new Error('chat_delete_unavailable'); },
  purge: async owner => { const { error } = await admin.rpc('purge_coach_chat', { p_owner: owner }); if (error) throw new Error('chat_delete_unavailable'); },
  generate: async (system, input, signal, onText) => generateVertexChat({
    model: resolveChatModel(Deno.env.get('VERTEX_CHAT_MODEL')), apiKey: Deno.env.get('VERTEX_API_KEY')!, system, input, signal, onText,
    onUsage: usage => usageByInput.set(input, usage),
    thinking: Deno.env.get('VERTEX_CHAT_THINKING_LEVEL') === 'low' ? 'low' : 'default',
  }),
});
Deno.serve(handler);
