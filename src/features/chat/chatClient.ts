import { fetch as streamingFetch } from 'expo/fetch';
import { readChatSse } from '../../../supabase/functions/_shared/chatStream';
import { supabase } from '@/services/auth/supabase';
import { validateChatAnswer, type ChatAnswer, type ChatEvidence } from '../../../supabase/functions/_shared/coachChat';

import { supabaseUrl, supabasePublishableKey } from '@/config/supabase';
import { resolveChatEndpoint } from '@/config/coachChat';

const { endpoint, localTest } = resolveChatEndpoint(process.env.EXPO_PUBLIC_COACH_CHAT_URL, supabaseUrl);
export const localChatTest = localTest;
export class ChatRequestError extends Error { constructor(message: string, readonly code: string) { super(message); } }
async function invoke(ownerId: string, body: unknown, signal?: AbortSignal, onText?: (text: string) => void) {
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) throw new Error('Chat requires a secure server connection.');
  const { data, error } = await supabase.auth.getSession();
  if (error || data.session?.user.id !== ownerId) throw new Error('Your sign-in changed. Reopen Chat.');
  const controller = new AbortController(); const relay = () => controller.abort();
  if (signal?.aborted) controller.abort(); else signal?.addEventListener('abort', relay);
  const timeout = setTimeout(relay, signal ? 85000 : 12000);
  try {
    const response = await (onText ? streamingFetch : fetch)(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}`, apikey: supabasePublishableKey, ...(onText ? { Accept: 'text/event-stream' } : {}) }, body: JSON.stringify(body), signal: controller.signal });
    let result: { requestId?: string; answer?: unknown; message?: string; code?: string } | undefined;
    if (response.ok && response.headers.get('Content-Type')?.includes('text/event-stream')) {
      await readChatSse(response as unknown as Response, value => {
        const event = value as { type?: string; text?: string; code?: string; message?: string; requestId?: string; answer?: unknown };
        if (event.type === 'error') throw new ChatRequestError(event.message ?? 'The reply could not finish.', event.code ?? 'coach_unavailable');
        if (event.type === 'text' && typeof event.text === 'string' && event.text.length <= 9600 && !/[0-9]/.test(event.text) && !result) onText?.(event.text);
        if (event.type === 'answer') { if (result) throw new Error('Duplicate chat reply.'); result = event; }
      });
      if (!result) throw new Error('The reply was interrupted before it could be verified.');
    } else result = await response.json();
    if (!result) throw new Error('Chat returned an empty reply.');
    if (response.status === 404) throw new ChatRequestError('Chat is being set up. Please try again later.', 'coach_not_deployed');
    if (!response.ok) throw new ChatRequestError(typeof result.message === 'string' ? result.message : 'Chat is unavailable. Try again later.', typeof result.code === 'string' ? result.code : 'unknown');
    return result;
  } finally { clearTimeout(timeout); signal?.removeEventListener('abort', relay); }
}
export async function sendCoachChat(ownerId: string, input: { conversationId: string; requestId: string; message: string; evidence: ChatEvidence }, signal: AbortSignal, onText?: (text: string) => void): Promise<ChatAnswer> {
  const response = await invoke(ownerId, { action: 'send', ...input }, signal, onText);
  if (response.requestId !== input.requestId) throw new Error('Chat returned a different request. Please reopen Chat.');
  return validateChatAnswer(response.answer, input.evidence);
}
export async function deleteCloudConversation(ownerId: string, conversationId: string): Promise<void> { await invoke(ownerId, { action: 'delete', conversationId }); }
export async function purgeCloudChat(ownerId: string): Promise<void> { await invoke(ownerId, { action: 'purge' }); }
