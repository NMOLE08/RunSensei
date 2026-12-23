-- Additive subscription quotas. Text stays in coach_chat_quota; live voice gets its own
-- UTC month counters. Both RPCs are service-role only and stay owner-scoped, so no client
-- can read or write usage and no client-supplied tier exists anywhere.
--
-- p_tier is the authoritative profile verified by an adapter against the RevenueCat API
-- for the authenticated Supabase UUID: 'free' | 'plus' | 'pro'. 'legacy' is the rollout-off
-- profile (the previous 40/day cap, voice allowed but uncounted) and is only ever passed while
-- SUBSCRIPTION_QUOTA_ENFORCEMENT is not 'on'. The old six-argument call, which passes no tier,
-- stays conservative and resolves to the free limits.

create table public.coach_voice_quota (
  user_id uuid not null references auth.users(id) on delete cascade,
  quota_month date not null,
  used integer not null default 0 check (used >= 0),
  primary key (user_id, quota_month)
);
create table public.coach_voice_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id text not null check (session_id ~ '^[A-Za-z0-9:_-]{1,100}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, session_id)
);
alter table public.coach_voice_quota enable row level security;
alter table public.coach_voice_sessions enable row level security;
revoke all on public.coach_voice_quota, public.coach_voice_sessions from anon, authenticated;
grant select, insert, update, delete on public.coach_voice_quota, public.coach_voice_sessions to service_role;

-- Two overloads: the six-argument form keeps pre-tier service-role callers working with
-- the previous 40-message limit, and the seven-argument form carries the authoritative tier.
-- p_tier has no default, so the arity alone disambiguates them for PostgREST.
create function public.reserve_coach_chat(p_owner uuid, p_conversation text, p_request text, p_fingerprint text, p_message text, p_evidence jsonb, p_tier text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare existing public.coach_chat_requests%rowtype; used_count integer; daily_limit integer;
  today date := (now() at time zone 'UTC')::date;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text, 0));
  if length(p_message) not between 1 and 3000 or octet_length(p_evidence::text) > 220000 then raise exception 'invalid_chat_input'; end if;
  if p_tier is not null and p_tier not in ('legacy','free','plus','pro') then raise exception 'invalid_quota_tier'; end if;
  daily_limit := case p_tier when 'legacy' then 40 when 'plus' then 20 when 'pro' then 60 else 3 end;
  if exists (select 1 from public.coach_chat_conversations where user_id=p_owner and id=p_conversation and deleted_at is not null) then return jsonb_build_object('kind','deleted'); end if;
  select * into existing from public.coach_chat_requests where user_id=p_owner and request_id=p_request;
  if found then
    if existing.input_fingerprint <> p_fingerprint or existing.conversation_id <> p_conversation then return jsonb_build_object('kind','conflict'); end if;
    return jsonb_build_object('kind',existing.state,'answer',existing.answer);
  end if;
  insert into public.coach_chat_quota(user_id,quota_day) values(p_owner,today) on conflict do nothing;
  select used into used_count from public.coach_chat_quota where user_id=p_owner and quota_day=today;
  if used_count >= daily_limit then return jsonb_build_object('kind','quota','limit',daily_limit); end if;
  insert into public.coach_chat_conversations(user_id,id) values(p_owner,p_conversation) on conflict do nothing;
  insert into public.coach_chat_requests(user_id,request_id,conversation_id,input_fingerprint,state,message,evidence) values(p_owner,p_request,p_conversation,p_fingerprint,'running',p_message,p_evidence);
  update public.coach_chat_quota set used=used+1 where user_id=p_owner and quota_day=today;
  return jsonb_build_object('kind','reserved','limit',daily_limit);
end;
$$;

-- Pre-tier callers (an Edge function or API build not yet redeployed) keep working and are
-- held to the previous 40-message limit instead of failing on a missing overload.
create or replace function public.reserve_coach_chat(p_owner uuid, p_conversation text, p_request text, p_fingerprint text, p_message text, p_evidence jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  return public.reserve_coach_chat(p_owner, p_conversation, p_request, p_fingerprint, p_message, p_evidence, 'legacy');
end;
$$;

-- Atomic live-session reservation shared by every relay instance. The owner advisory lock
-- serialises concurrent cloud instances, the session primary key keeps a retried reservation
-- from counting twice, and usage only increments after a session row is written in the same
-- transaction. Sessions are counted for the UTC calendar month and only for a successful
-- model setup, so failed connects never reach this function.
create function public.reserve_coach_voice(p_owner uuid, p_session text, p_tier text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare voice_limit integer; used_count integer;
  v_quota_month date := date_trunc('month', now() at time zone 'UTC')::date;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text, 1));
  if p_session is null or p_session !~ '^[A-Za-z0-9:_-]{1,100}$' then raise exception 'invalid_voice_session'; end if;
  if p_tier is not null and p_tier not in ('legacy','free','plus','pro') then raise exception 'invalid_quota_tier'; end if;
  if exists (select 1 from public.coach_voice_sessions where user_id=p_owner and session_id=p_session) then
    return jsonb_build_object('kind','reserved','replayed',true);
  end if;
  if p_tier = 'legacy' then return jsonb_build_object('kind','reserved','counted',false); end if;
  voice_limit := case p_tier when 'plus' then 3 when 'pro' then 12 else 0 end;
  if voice_limit = 0 then return jsonb_build_object('kind','denied','limit',0); end if;
  insert into public.coach_voice_quota(user_id,quota_month) values(p_owner,v_quota_month) on conflict do nothing;
  select used into used_count from public.coach_voice_quota cqv where user_id=p_owner and cqv.quota_month=v_quota_month;
  if used_count >= voice_limit then return jsonb_build_object('kind','quota','limit',voice_limit,'used',used_count); end if;
  insert into public.coach_voice_sessions(user_id,session_id) values(p_owner,p_session);
  update public.coach_voice_quota cqv set used=used+1 where user_id=p_owner and cqv.quota_month=v_quota_month;
  return jsonb_build_object('kind','reserved','counted',true,'limit',voice_limit,'used',used_count+1);
end;
$$;

revoke all on function public.reserve_coach_chat(uuid,text,text,text,text,jsonb), public.reserve_coach_chat(uuid,text,text,text,text,jsonb,text) from public,anon,authenticated;
revoke all on function public.reserve_coach_voice(uuid,text,text) from public,anon,authenticated;
grant execute on function public.reserve_coach_chat(uuid,text,text,text,text,jsonb), public.reserve_coach_chat(uuid,text,text,text,text,jsonb,text), public.reserve_coach_voice(uuid,text,text) to service_role;
