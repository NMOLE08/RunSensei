import { createClient } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { channel } from 'expo-updates';
import { Platform } from 'react-native';
import { supabaseStorage } from '@/data/supabaseStorage';
import { parseAuthRedirect } from './authRedirect';
import { androidAuthCallbackUrl, createAndroidGoogleSignInUrl, exchangeAndroidGoogleSignInCode } from './androidAppLinkSignIn';
import { supabaseUrl, supabasePublishableKey } from '@/config/supabase';

// Older Jest mocks do not implement this native browser cleanup helper.
WebBrowser.maybeCompleteAuthSession?.();

export const supabase = createClient(supabaseUrl, supabasePublishableKey, { auth: { storage: supabaseStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });

const useAndroidAppLink = Platform.OS === 'android' && channel === 'production';

export function authCallbackUrl(): string {
  return useAndroidAppLink ? androidAuthCallbackUrl() : Linking.createURL('auth/callback');
}

let pendingCallback: { url: string; result: Promise<boolean> } | null = null;
export async function completeAuthRedirect(callbackUrl: string): Promise<boolean> {
  let expected: string;
  try { expected = authCallbackUrl(); } catch { return false; }
  const parsed = parseAuthRedirect(callbackUrl, expected);
  if (parsed.kind === 'unrelated' || parsed.kind === 'incomplete' || (useAndroidAppLink && parsed.kind === 'tokens')) return false;
  if (parsed.kind === 'error') throw new Error('Sign-in could not be completed. Please try again.');
  const callbackKey = parsed.kind === 'code' ? parsed.code : callbackUrl;
  if (pendingCallback?.url === callbackKey) return pendingCallback.result;
  const result = (async () => {
    if (parsed.kind === 'code') {
      const { error } = useAndroidAppLink
        ? await supabase.auth.setSession(await exchangeAndroidGoogleSignInCode(parsed.code, expected))
        : await supabase.auth.exchangeCodeForSession(parsed.code);
      if (error) throw error;
    } else {
      const { error } = await supabase.auth.setSession({ access_token: parsed.accessToken, refresh_token: parsed.refreshToken });
      if (error) throw error;
    }
    return true;
  })();
  pendingCallback = { url: callbackKey, result };
  try { const completed = await result; setTimeout(() => { if (pendingCallback?.result === result) pendingCallback = null; }, 10000); return completed; } catch (error) { if (pendingCallback?.result === result) pendingCallback = null; throw error; }
}

export async function signInWithGoogle(): Promise<void> {
  const redirectTo = authCallbackUrl();
  let url: string;
  if (useAndroidAppLink) {
    url = await createAndroidGoogleSignInUrl(redirectTo);
  } else {
    const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
    if (error || !data.url) throw error ?? new Error('Google sign-in could not be started.');
    url = data.url;
  }
  const result = await WebBrowser.openAuthSessionAsync(url, redirectTo);
  if (result.type !== 'success') throw new Error('Google sign-in was cancelled.');
  if (!await completeAuthRedirect(result.url)) throw new Error('Google did not return to the app correctly. Check the sign-in redirect settings.');
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    if (error.status === 400 || error.code === 'invalid_credentials') {
      throw new Error('Incorrect email or password. Please try again.');
    }
    throw new Error('Email sign-in could not be completed. Check your connection and try again.');
  }
}
