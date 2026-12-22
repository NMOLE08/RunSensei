create table public.coach_reply_reports (
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('text', 'live')),
  reply_id text not null check (char_length(reply_id) between 1 and 120),
  reply_text text not null check (char_length(reply_text) between 1 and 6000),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  primary key (user_id, source, reply_id)
);
create index coach_reply_reports_review_queue
  on public.coach_reply_reports (created_at) where reviewed_at is null;
alter table public.coach_reply_reports enable row level security;
revoke all on public.coach_reply_reports from public, anon, authenticated;
grant select, update (reviewed_at) on public.coach_reply_reports to service_role;

create function public.report_coach_reply(
  p_expected_owner uuid, p_source text, p_reply_id text, p_reply_text text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  reporter uuid := auth.uid();
begin
  if reporter is null or reporter is distinct from p_expected_owner then
    raise exception 'Sign in to report a coach reply' using errcode = '42501';
  end if;
  if p_source is null or p_source not in ('text', 'live')
    or coalesce(char_length(btrim(p_reply_id)), 0) not between 1 and 120
    or coalesce(char_length(btrim(p_reply_text)), 0) not between 1 and 6000 then
    raise exception 'Invalid coach reply report' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('coach-report:' || reporter::text, 0));
  if exists (select 1 from public.coach_reply_reports
    where user_id = reporter and source = p_source and reply_id = btrim(p_reply_id)) then
    return;
  end if;
  if (select count(*) from public.coach_reply_reports
    where user_id = reporter and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Coach reply report limit reached' using errcode = 'P0001';
  end if;
  insert into public.coach_reply_reports (user_id, source, reply_id, reply_text)
  values (reporter, p_source, btrim(p_reply_id), btrim(p_reply_text));
end;
$$;
revoke all on function public.report_coach_reply(uuid, text, text, text) from public, anon;
grant execute on function public.report_coach_reply(uuid, text, text, text) to authenticated;
