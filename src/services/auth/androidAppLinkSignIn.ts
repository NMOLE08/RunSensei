import { AuthRequest } from 'expo-auth-session';
import { supabaseStorage } from '@/data/supabaseStorage';
import { supabaseUrl, supabasePublishableKey } from '@/config/supabase';

const verifierKey = 'android-app-link-sign-in';
const verifierLifetimeMs = 15 * 60 * 1000;

export function androidAuthCallbackUrl(): string {
  const value = process.env.EXPO_PUBLIC_ANDROID_AUTH_CALLBACK_URL?.trim();
  try {
    const url = new URL(value ?? '');
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port
      && /^\/(?:[\w-]+\/)*auth\/callback\/$/.test(url.pathname) && !url.search && !url.hash
      && url.href === value) return url.href;
  } catch {
    // Configuration errors never fall back to a custom OAuth scheme in production.
  }
  throw new Error('Torto’s sign-in link is not configured for this Android build.');
}

export async function createAndroidGoogleSignInUrl(callback: string): Promise<string> {
  const request = new AuthRequest({ clientId: 'google', redirectUri: callback, usePKCE: true });
  const { codeChallenge } = await request.getAuthRequestConfigAsync();
  if (!codeChallenge || !request.codeVerifier) throw new Error('Secure Google sign-in could not be started.');
  await supabaseStorage.setItem(verifierKey, JSON.stringify({
    callback, verifier: request.codeVerifier, expiresAt: Date.now() + verifierLifetimeMs,
  }));
  const authorize = new URL('/auth/v1/authorize', supabaseUrl);
  authorize.search = new URLSearchParams({
    provider: 'google',
    redirect_to: callback,
    code_challenge: codeChallenge,
    code_challenge_method: 's256',
  }).toString();
  return authorize.href;
}

export async function exchangeAndroidGoogleSignInCode(code: string, callback: string) {
  const saved = await supabaseStorage.getItem(verifierKey);
  const pending = saved ? JSON.parse(saved) : null;
  if (pending?.callback !== callback || typeof pending?.verifier !== 'string' || !(pending.expiresAt > Date.now())) {
    throw new Error('This sign-in has expired. Start again in Torto.');
  }

  const response = await fetch(new URL('/auth/v1/token?grant_type=pkce', supabaseUrl).href, {
    method: 'POST',
    headers: { apikey: supabasePublishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ auth_code: code, code_verifier: pending.verifier }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error('Google sign-in could not be completed. Start again in Torto.');
  const { access_token, refresh_token } = await response.json();
  if (typeof access_token !== 'string' || typeof refresh_token !== 'string' || !access_token || !refresh_token) {
    throw new Error('Google sign-in returned an incomplete session.');
  }
  await supabaseStorage.removeItem(verifierKey);
  return { access_token, refresh_token };
}
