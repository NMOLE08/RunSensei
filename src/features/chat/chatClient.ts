import { supabase } from '@/services/auth/supabase';
import { validateChatAnswer, type ChatAnswer, type ChatEvidence } from '../../../supabase/functions/_shared/coachChat';

export const localChatTest = !!process.env.EXPO_PUBLIC_COACH_CHAT_URL;
const endpoint = process.env.EXPO_PUBLIC_COACH_CHAT_URL || 'https://simzbjtoyxvdswasccid.supabase.co/functions/v1/coach-chat';
async function invoke(ownerId: string, body: unknown, signal?: AbortSignal) {
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) throw new Error('Chat requires a secure server connection.');
  const { data, error } = await supabase.auth.getSession();
  if (error || data.session?.user.id !== ownerId) throw new Error('Your sign-in changed. Reopen Chat.');
  const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}`, apikey: 'sb_publishable_XLAsF4_zpU413VzmfpnU9g_BtD7k9SL' }, body: JSON.stringify(body), signal });
  const result = await response.json();
  if (!response.ok) throw new Error(typeof result.message === 'string' ? result.message : 'Chat is unavailable. Try again later.');
  return result;
}
export async function sendCoachChat(ownerId: string, input: { conversationId: string; requestId: string; message: string; evidence: ChatEvidence }, signal: AbortSignal): Promise<ChatAnswer> {
  const response = await invoke(ownerId, { action: 'send', ...input }, signal);
  if (response.requestId !== input.requestId) throw new Error('Chat returned a different request. Please reopen Chat.');
  return validateChatAnswer(response.answer, input.evidence);
}
export async function deleteCloudConversation(ownerId: string, conversationId: string): Promise<void> { await invoke(ownerId, { action: 'delete', conversationId }); }
