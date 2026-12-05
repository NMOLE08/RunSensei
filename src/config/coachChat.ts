/** Hosted Supabase is the default; loopback is an explicit development override. */
export function resolveChatEndpoint(override: string | undefined, supabaseUrl: string) {
  const endpoint = override || `${supabaseUrl.replace(/\/$/, '')}/functions/v1/coach-chat`;
  const url = new URL(endpoint);
  const localTest = url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname);
  if (url.protocol !== 'https:' && !localTest) throw new Error('Chat requires a secure server connection.');
  return { endpoint, localTest };
}
