import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { QUOTA_PROFILES } from '../../supabase/functions/_shared/subscriptionQuota';

const root = join(__dirname, '../..');
const migration = readFileSync(join(root, 'supabase/migrations/20261223100000_subscription_quota.sql'), 'utf8');

test('keeps voice usage server-side, owner-scoped and cascading with account deletion', () => {
  expect(migration).toMatch(/coach_voice_quota \(\s*user_id uuid not null references auth\.users\(id\) on delete cascade/);
  expect(migration).toMatch(/coach_voice_sessions \(\s*user_id uuid not null references auth\.users\(id\) on delete cascade/);
  expect(migration).toContain("primary key (user_id, quota_month)");
  expect(migration).toContain("primary key (user_id, session_id)");
  expect(migration).toContain('alter table public.coach_voice_quota enable row level security');
  expect(migration).toContain('revoke all on public.coach_voice_quota, public.coach_voice_sessions from anon, authenticated');
  expect(migration).not.toMatch(/grant [^;]* on public\.coach_voice_(quota|sessions) to (anon|authenticated)/);
});
test('grants both reservation functions to the service role only', () => {
  expect(migration).toContain('revoke all on function public.reserve_coach_chat(uuid,text,text,text,text,jsonb), public.reserve_coach_chat(uuid,text,text,text,text,jsonb,text) from public,anon,authenticated');
  expect(migration).toContain('revoke all on function public.reserve_coach_voice(uuid,text,text) from public,anon,authenticated');
  expect(migration).toContain('grant execute on function public.reserve_coach_chat(uuid,text,text,text,text,jsonb), public.reserve_coach_chat(uuid,text,text,text,text,jsonb,text), public.reserve_coach_voice(uuid,text,text) to service_role');
  expect(migration).not.toMatch(/grant execute on function public\.reserve_coach_(chat|voice)[^;]* to (public|anon|authenticated)/);
});
test('recreates the chat reservation with an authoritative tier and its old callers intact', () => {
  // The pre-tier six-argument overload still exists and is preserves the original daily limit.
  expect(migration).toMatch(/create or replace function public\.reserve_coach_chat\(p_owner uuid, p_conversation text, p_request text, p_fingerprint text, p_message text, p_evidence jsonb\)/);
  expect(migration).toMatch(/return public\.reserve_coach_chat\(p_owner, p_conversation, p_request, p_fingerprint, p_message, p_evidence, 'legacy'\);/);
  // p_tier has no default, so the arity alone disambiguates the two overloads for PostgREST.
  expect(migration).toMatch(/create function public\.reserve_coach_chat\(p_owner uuid, p_conversation text, p_request text, p_fingerprint text, p_message text, p_evidence jsonb, p_tier text\)/);
  expect(migration).not.toMatch(/reserve_coach_chat\([^)]*p_tier text default/);
  // An unknown or missing tier resolves to the free limits, never to a paid profile.
  expect(migration).toContain("if p_tier is not null and p_tier not in ('legacy','free','plus','pro') then raise exception 'invalid_quota_tier';");
  expect(migration).toMatch(/perform pg_catalog\.pg_advisory_xact_lock\(pg_catalog\.hashtextextended\(p_owner::text, 0\)\)/);
  expect(migration).toMatch(/if existing\.input_fingerprint <> p_fingerprint or existing\.conversation_id <> p_conversation then return jsonb_build_object\('kind','conflict'\)/);
});
test('matches the published chat limits in SQL and TypeScript', () => {
  const chatCase = `case p_tier when 'legacy' then ${QUOTA_PROFILES.legacy.dailyText} when 'plus' then 20 when 'pro' then 60 else ${QUOTA_PROFILES.free.dailyText} end`;
  expect(migration).toContain(`daily_limit := ${chatCase};`);
});
test('counts voice sessions for the UTC calendar month with idempotent atomic reservation', () => {
  const voiceCase = `case p_tier when 'plus' then 3 when 'pro' then 12 else ${QUOTA_PROFILES.free.monthlyVoice} end`;
  expect(migration).toContain(`voice_limit := ${voiceCase};`);
  expect(migration).toContain("v_quota_month date := date_trunc('month', now() at time zone 'UTC')::date;");
  expect(migration).toMatch(/perform pg_catalog\.pg_advisory_xact_lock\(pg_catalog\.hashtextextended\(p_owner::text, 1\)\)/);
  // A replayed session id returns the earlier reservation instead of counting twice.
  expect(migration).toMatch(/if exists \(select 1 from public\.coach_voice_sessions where user_id=p_owner and session_id=p_session\) then\s*return jsonb_build_object\('kind','reserved','replayed',true\)/);
  // Usage only increments in the same transaction that writes the session row.
  expect(migration).toMatch(/insert into public\.coach_voice_sessions\(user_id,session_id\) values\(p_owner,p_session\);\s*update public\.coach_voice_quota(?:\s+\w+)? set used=used\+1/);
  expect(migration).toMatch(/if p_tier = 'legacy' then return jsonb_build_object\('kind','reserved','counted',false\); end if;/);
});

test('the forward migration replaces the paid text caps and restricts voice lease RPCs', () => {
  const next = readFileSync(join(process.cwd(), 'supabase/migrations/20261224110000_coach_voice_minutes.sql'), 'utf8');
  expect(next).toContain("when 'plus' then " + QUOTA_PROFILES.plus.dailyText + " when 'pro' then null");
  expect(next).toContain(`when 'plus' then ${(QUOTA_PROFILES.plus.monthlyVoice ?? 0) * 60} when 'pro' then ${(QUOTA_PROFILES.pro.monthlyVoice ?? 0) * 60}`);
  expect(next).toContain('and finalized_at is null');
  expect(next).toContain('public.finalize_coach_voice_minutes(uuid,text) from public,anon,authenticated');
  expect(next).toContain('public.finalize_coach_voice_minutes(uuid,text) to service_role');
});
