// Live voice quota adapter for the coach relay. Deploy separately with
// `supabase functions deploy coach-voice` before rolling out the relay change.
// eslint-disable-next-line import/no-unresolved
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { createCoachVoiceHandler } from '../_shared/coachVoiceRequest.ts';
import { quotaEnforcementEnabled, resolveSubscriptionTier } from '../_shared/subscriptionQuota.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
const handler = createCoachVoiceHandler({
  relaySecret: Deno.env.get('COACH_VOICE_RELAY_SECRET') ?? '',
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
    const { data, error } = await admin.rpc('reserve_coach_voice_minutes', { p_owner: input.ownerId, p_session: input.sessionId, p_tier: input.tier });
    if (error) throw new Error('voice_storage_unavailable');
    return data;
  },
  finalize: async input => {
    const { error } = await admin.rpc('finalize_coach_voice_minutes', { p_owner: input.ownerId, p_session: input.sessionId });
    if (error) throw new Error('voice_storage_unavailable');
  },
});
Deno.serve(handler);
