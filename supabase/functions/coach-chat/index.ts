// Production Supabase adapter. Local-only development tools live in server/chat/.
// eslint-disable-next-line import/no-unresolved
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { createCoachChatHandler } from '../_shared/coachChatRequest.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
const handler = createCoachChatHandler({
  configured: () => !!Deno.env.get('VERTEX_API_KEY') && !!Deno.env.get('VERTEX_CHAT_MODEL'),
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
  generate: async (system, input, signal) => {
    const model = Deno.env.get('VERTEX_CHAT_MODEL')!;
    if (!/^[a-zA-Z0-9._-]+$/.test(model)) throw new Error('invalid_model_configuration');
    const response = await fetch(`https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('VERTEX_API_KEY')! }, signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]), body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: JSON.stringify(input) }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 3000, responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', required: ['paragraphs', 'factIds', 'sourceIds', 'suggestedQuestions'], properties: { paragraphs: { type: 'ARRAY', items: { type: 'STRING' } }, factIds: { type: 'ARRAY', items: { type: 'STRING' } }, sourceIds: { type: 'ARRAY', items: { type: 'STRING' } }, suggestedQuestions: { type: 'ARRAY', items: { type: 'STRING' } } } } } }) });
    if (!response.ok) throw new Error('vertex_unavailable');
    const result = await response.json(); const candidate = result.candidates?.[0];
    if (candidate?.finishReason !== 'STOP') throw new Error('incomplete_response');
    return JSON.parse(candidate.content.parts.filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join(''));
  },
});
Deno.serve(handler);
