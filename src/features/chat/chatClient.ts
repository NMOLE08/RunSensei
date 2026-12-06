import { supabase } from '@/services/auth/supabase';
import { validateChatAnswer, type ChatAnswer, type ChatEvidence } from '../../../supabase/functions/_shared/coachChat';

import { supabaseUrl, supabasePublishableKey } from '@/config/supabase';
import { resolveChatEndpoint } from '@/config/coachChat';

const { endpoint, localTest } = resolveChatEndpoint(process.env.EXPO_PUBLIC_COACH_CHAT_URL, supabaseUrl);
export const localChatTest = localTest;
export class ChatRequestError extends Error { constructor(message: string, readonly code: string) { super(message); } }
async function invoke(ownerId: string, body: unknown, signal?: AbortSignal) {
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) throw new Error('Chat requires a secure server connection.');
  const { data, error } = await supabase.auth.getSession();
  if (error || data.session?.user.id !== ownerId) throw new Error('Your sign-in changed. Reopen Chat.');
  const controller = new AbortController(); const relay = () => controller.abort();
  if (signal?.aborted) controller.abort(); else signal?.addEventListener('abort', relay);
  const timeout = setTimeout(relay, signal ? 85000 : 12000);
  try {
    const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}`, apikey: supabasePublishableKey }, body: JSON.stringify(body), signal: controller.signal });
    const result = await response.json();
    if (response.status === 404) throw new ChatRequestError('Chat is being set up. Please try again later.', 'coach_not_deployed');
    if (!response.ok) throw new ChatRequestError(typeof result.message === 'string' ? result.message : 'Chat is unavailable. Try again later.', typeof result.code === 'string' ? result.code : 'unknown');
    return result;
  } finally { clearTimeout(timeout); signal?.removeEventListener('abort', relay); }
}
export async function sendCoachChat(ownerId: string, input: { conversationId: string; requestId: string; message: string; evidence: ChatEvidence }, signal: AbortSignal): Promise<ChatAnswer> {
  const response = await invoke(ownerId, { action: 'send', ...input }, signal);
  if (response.requestId !== input.requestId) throw new Error('Chat returned a different request. Please reopen Chat.');
  return validateChatAnswer(response.answer, input.evidence);
}
export async function deleteCloudConversation(ownerId: string, conversationId: string): Promise<void> { await invoke(ownerId, { action: 'delete', conversationId }); }
export async function purgeCloudChat(ownerId: string): Promise<void> { await invoke(ownerId, { action: 'purge' }); }
