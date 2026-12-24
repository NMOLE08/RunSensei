create or replace function public.reserve_coach_chat(p_owner uuid, p_conversation text, p_request text, p_fingerprint text, p_message text, p_evidence jsonb, p_tier text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare existing public.coach_chat_requests%rowtype; used_count integer; daily_limit integer;
  today date := (now() at time zone 'UTC')::date;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text, 0));
  if length(p_message) not between 1 and 3000 or octet_length(p_evidence::text) > 220000 then raise exception 'invalid_chat_input'; end if;
  if p_tier is not null and p_tier not in ('legacy','free','plus','pro') then raise exception 'invalid_quota_tier'; end if;
  daily_limit := case p_tier when 'legacy' then 40 when 'plus' then 100 when 'pro' then null else 3 end;
  if exists (select 1 from public.coach_chat_conversations where user_id=p_owner and id=p_conversation and deleted_at is not null) then return jsonb_build_object('kind','deleted'); end if;
  select * into existing from public.coach_chat_requests where user_id=p_owner and request_id=p_request;
  if found then
    if existing.input_fingerprint <> p_fingerprint or existing.conversation_id <> p_conversation then return jsonb_build_object('kind','conflict'); end if;
    return jsonb_build_object('kind',existing.state,'answer',existing.answer);
  end if;
  insert into public.coach_chat_quota(user_id,quota_day) values(p_owner,today) on conflict do nothing;
  select used into used_count from public.coach_chat_quota where user_id=p_owner and quota_day=today;
  if daily_limit is not null and used_count >= daily_limit then return jsonb_build_object('kind','quota','limit',daily_limit); end if;
  insert into public.coach_chat_conversations(user_id,id) values(p_owner,p_conversation) on conflict do nothing;
  insert into public.coach_chat_requests(user_id,request_id,conversation_id,input_fingerprint,state,message,evidence) values(p_owner,p_request,p_conversation,p_fingerprint,'running',p_message,p_evidence);
  update public.coach_chat_quota set used=used+1 where user_id=p_owner and quota_day=today;
  return jsonb_build_object('kind','reserved','limit',daily_limit);
end;
$$;

create table public.coach_voice_minute_leases (
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id text not null check (session_id ~ '^[A-Za-z0-9:_-]{1,100}$'),
  quota_month date not null,
  reserved_at timestamptz not null,
  allocated integer not null check (allocated between 1 and 300),
  charged integer not null check (charged between 0 and allocated),
  finalized_at timestamptz,
  primary key (user_id, session_id)
);
create index coach_voice_minute_leases_month
  on public.coach_voice_minute_leases(user_id, quota_month);
alter table public.coach_voice_minute_leases enable row level security;
revoke all on public.coach_voice_minute_leases from public, anon, authenticated;

create function public.reserve_coach_voice_minutes(p_owner uuid, p_session text, p_tier text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_at timestamptz;
  v_month date;
  v_allocated integer;
  v_remaining integer;
  v_used bigint;
  v_limit integer;
  v_lease public.coach_voice_minute_leases%rowtype;
begin
  if p_tier is null or p_tier not in ('free','plus','pro') then raise exception 'invalid_quota_tier'; end if;
  if p_session is null or p_session !~ '^[A-Za-z0-9:_-]{1,100}$' then raise exception 'invalid_voice_session'; end if;
  v_limit := case p_tier when 'plus' then 3900 when 'pro' then 9000 else 0 end;
  if v_limit = 0 then return jsonb_build_object('kind','denied'); end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text,1));
  v_at := clock_timestamp();
  v_month := date_trunc('month',v_at at time zone 'UTC')::date;
  select * into v_lease from public.coach_voice_minute_leases
    where user_id=p_owner and session_id=p_session;
  if found then
    v_remaining := floor(extract(epoch from v_lease.reserved_at + make_interval(secs => v_lease.allocated) - v_at));
    if v_lease.finalized_at is not null or v_lease.quota_month <> v_month or v_remaining < 1 then
      return jsonb_build_object('kind','quota');
    end if;
    return jsonb_build_object('kind','reserved','counted',true,'expiresInSeconds',v_remaining);
  end if;
  select coalesce(sum(charged),0) into v_used from public.coach_voice_minute_leases
    where user_id=p_owner and quota_month=v_month;
  v_remaining := greatest(0, v_limit-v_used)::integer;
  -- Keep each reservation within its own UTC billing month.
  v_allocated := least(300, v_remaining,
    floor(extract(epoch from ((v_month + interval '1 month') at time zone 'UTC') - v_at))::integer);
  if v_allocated < 1 then return jsonb_build_object('kind','quota'); end if;
  insert into public.coach_voice_minute_leases
    (user_id,session_id,quota_month,reserved_at,allocated,charged)
    values (p_owner,p_session,v_month,v_at,v_allocated,v_allocated);
  return jsonb_build_object('kind','reserved','counted',true,'expiresInSeconds',v_allocated);
end;
$$;

create function public.finalize_coach_voice_minutes(p_owner uuid, p_session text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_at timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text,1));
  v_at := clock_timestamp();
  update public.coach_voice_minute_leases
    set charged = least(allocated, greatest(0, ceil(extract(epoch from v_at - reserved_at))::integer)),
        finalized_at = v_at
    where user_id=p_owner and session_id=p_session and finalized_at is null;
end;
$$;

revoke all on function public.reserve_coach_voice_minutes(uuid,text,text),
  public.finalize_coach_voice_minutes(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_coach_voice_minutes(uuid,text,text),
  public.finalize_coach_voice_minutes(uuid,text) to service_role;
