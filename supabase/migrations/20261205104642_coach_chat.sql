-- Additive chat storage. No GPS routes, credentials or changes to training plans.
create table public.coach_chat_conversations (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9:_-]{1,100}$'),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id,id)
);
create table public.coach_chat_requests (
  user_id uuid not null,
  request_id text not null check (request_id ~ '^[A-Za-z0-9:_-]{1,100}$'),
  conversation_id text not null,
  input_fingerprint text not null check (length(input_fingerprint) = 64),
  state text not null check (state in ('running','complete','failed','cancelled')),
  message text check (length(message) <= 3000),
  evidence jsonb,
  answer jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id,request_id),
  foreign key (user_id,conversation_id) references public.coach_chat_conversations(user_id,id) on delete cascade
);
create index coach_chat_requests_conversation on public.coach_chat_requests(user_id,conversation_id,created_at desc);
create table public.coach_chat_quota (
  user_id uuid not null references auth.users(id) on delete cascade,
  quota_day date not null,
  used integer not null default 0 check (used >= 0),
  primary key (user_id,quota_day)
);
alter table public.coach_chat_conversations enable row level security;
alter table public.coach_chat_requests enable row level security;
alter table public.coach_chat_quota enable row level security;
revoke all on public.coach_chat_conversations, public.coach_chat_requests, public.coach_chat_quota from anon, authenticated;
grant select on public.coach_chat_conversations, public.coach_chat_requests to authenticated;
grant select, update on public.coach_chat_conversations, public.coach_chat_requests to service_role;
create policy chat_conversations_owned on public.coach_chat_conversations for select to authenticated using ((select auth.uid()) = user_id and deleted_at is null);
create policy chat_requests_owned on public.coach_chat_requests for select to authenticated using ((select auth.uid()) = user_id and state <> 'cancelled');
create policy chat_conversations_service on public.coach_chat_conversations for all to service_role using (true) with check (true);
create policy chat_requests_service on public.coach_chat_requests for all to service_role using (true) with check (true);

create function public.reserve_coach_chat(p_owner uuid, p_conversation text, p_request text, p_fingerprint text, p_message text, p_evidence jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare existing public.coach_chat_requests%rowtype; used_count integer; today date := (now() at time zone 'UTC')::date;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text, 0));
  if length(p_message) not between 1 and 3000 or octet_length(p_evidence::text) > 220000 then raise exception 'invalid_chat_input'; end if;
  if exists (select 1 from public.coach_chat_conversations where user_id=p_owner and id=p_conversation and deleted_at is not null) then return jsonb_build_object('kind','deleted'); end if;
  select * into existing from public.coach_chat_requests where user_id=p_owner and request_id=p_request;
  if found then
    if existing.input_fingerprint <> p_fingerprint or existing.conversation_id <> p_conversation then return jsonb_build_object('kind','conflict'); end if;
    return jsonb_build_object('kind',existing.state,'answer',existing.answer);
  end if;
  insert into public.coach_chat_quota(user_id,quota_day) values(p_owner,today) on conflict do nothing;
  select used into used_count from public.coach_chat_quota where user_id=p_owner and quota_day=today;
  if used_count >= 40 then return jsonb_build_object('kind','quota'); end if;
  insert into public.coach_chat_conversations(user_id,id) values(p_owner,p_conversation) on conflict do nothing;
  insert into public.coach_chat_requests(user_id,request_id,conversation_id,input_fingerprint,state,message,evidence) values(p_owner,p_request,p_conversation,p_fingerprint,'running',p_message,p_evidence);
  update public.coach_chat_quota set used=used+1 where user_id=p_owner and quota_day=today;
  return jsonb_build_object('kind','reserved');
end;
$$;

create function public.delete_coach_chat(p_owner uuid, p_conversation text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text, 0));
  insert into public.coach_chat_conversations(user_id,id,deleted_at) values(p_owner,p_conversation,now()) on conflict(user_id,id) do update set deleted_at=excluded.deleted_at;
  -- Keep only idempotency/quota metadata, removing all private conversation content.
  update public.coach_chat_requests set state='cancelled',message=null,evidence=null,answer=null where user_id=p_owner and conversation_id=p_conversation;
end;
$$;
revoke all on function public.reserve_coach_chat(uuid,text,text,text,text,jsonb) from public,anon,authenticated;
revoke all on function public.delete_coach_chat(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_coach_chat(uuid,text,text,text,text,jsonb), public.delete_coach_chat(uuid,text) to service_role;

create function public.purge_coach_chat(p_owner uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text, 0));
  update public.coach_chat_conversations set deleted_at=now() where user_id=p_owner;
  update public.coach_chat_requests set state='cancelled',message=null,evidence=null,answer=null where user_id=p_owner;
  -- Minimal quota/idempotency metadata survives content deletion, preventing quota resets.
end;
$$;
revoke all on function public.purge_coach_chat(uuid) from public,anon,authenticated;
grant execute on function public.purge_coach_chat(uuid) to service_role;
