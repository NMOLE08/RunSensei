// Production Supabase adapter. Local-only development tools live in server/chat/.
// eslint-disable-next-line import/no-unresolved
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { generateVertexChat, resolveChatModel } from '../_shared/vertexChat.ts';
import { createCoachChatHandler } from '../_shared/coachChatRequest.ts';
import { quotaEnforcementEnabled, resolveSubscriptionTier } from '../_shared/subscriptionQuota.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
const handler = createCoachChatHandler({
  configured: () => !!Deno.env.get('VERTEX_API_KEY'),
  verify: async authorization => {
    const client = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
    const { data, error } = await client.auth.getUser(); return error ? null : data.user?.id ?? null;
  },
  subscriptionTier: ownerId => resolveSubscriptionTier({
    enabled: quotaEnforcementEnabled(Deno.env.get('SUBSCRIPTION_QUOTA_ENFORCEMENT')),
    secretKey: Deno.env.get('REVENUECAT_SECRET_API_KEY') ?? '',
    userId: ownerId,
  }),
  reserve: async input => {
    const { data, error } = await admin.rpc('reserve_coach_chat', { p_owner: input.ownerId, p_conversation: input.conversationId, p_request: input.requestId, p_fingerprint: input.fingerprint, p_message: input.message, p_evidence: input.evidence, p_tier: input.tier });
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
    thinking: Deno.env.get('VERTEX_CHAT_THINKING_LEVEL') === 'low' ? 'low' : 'default',
  }),
});
Deno.serve(handler);
