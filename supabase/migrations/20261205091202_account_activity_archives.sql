-- Slice 1 of docs/cloud-activity-retention-plan.md: account-owned activity archive.
-- Metadata is published only by publish_own_activity_archive after every expected
-- part is present, so a paged History listing never points at an incomplete upload.
-- Clients can read and delete their own metadata, but cannot insert or update it.
-- Parts are read/insert/delete for their owner, except that inserts and deletes are
-- refused once metadata has been published for that activity. No service credential
-- is used by the app; owner-only RLS applies throughout.
create table if not exists public.account_activity_archives (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id text not null,
  ended_at_ms bigint not null,
  summary jsonb not null default '{}'::jsonb,
  part_count integer not null check (part_count > 0),
  published_at timestamptz not null default now(),
  primary key (user_id, activity_id)
);

create table if not exists public.account_activity_archive_parts (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id text not null,
  part_index integer not null check (part_index >= 0),
  payload jsonb not null,
  primary key (user_id, activity_id, part_index)
);

-- Paged History reads one account's activities newest end time first.
create index if not exists account_activity_archives_history_page
  on public.account_activity_archives (user_id, ended_at_ms desc);

alter table public.account_activity_archives enable row level security;
alter table public.account_activity_archive_parts enable row level security;

-- Metadata is client-readable and client-deletable only. Publication happens
-- through the SECURITY DEFINER RPC below.
create policy "activity_archives_select_own" on public.account_activity_archives for select to authenticated using ((select auth.uid()) = user_id);
create policy "activity_archives_delete_own" on public.account_activity_archives for delete to authenticated using ((select auth.uid()) = user_id);

-- Parts are mutable only before the activity has published metadata.
create policy "activity_archive_parts_select_own" on public.account_activity_archive_parts for select to authenticated using ((select auth.uid()) = user_id);
create policy "activity_archive_parts_insert_own" on public.account_activity_archive_parts for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and not exists (
      select 1
      from public.account_activity_archives a
      where a.user_id = (select auth.uid())
        and a.activity_id = account_activity_archive_parts.activity_id
    )
  );
create policy "activity_archive_parts_delete_own" on public.account_activity_archive_parts for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and not exists (
      select 1
      from public.account_activity_archives a
      where a.user_id = (select auth.uid())
        and a.activity_id = account_activity_archive_parts.activity_id
    )
  );

revoke all on public.account_activity_archives, public.account_activity_archive_parts from anon, authenticated;
grant select, delete on public.account_activity_archives to authenticated;
grant select, insert, delete on public.account_activity_archive_parts to authenticated;

-- Publishes one activity's metadata after verifying the caller owns an exact
-- contiguous set of parts 0..p_part_count-1. SECURITY DEFINER is required because
-- clients have no metadata insert grant; the function stays narrowly scoped to
-- auth.uid() and never accepts a caller-supplied user id. Idempotent: republishing
-- the same activity with the same part count leaves the row unchanged.
create or replace function public.publish_own_activity_archive(
  p_activity_id text,
  p_ended_at_ms bigint,
  p_summary jsonb,
  p_part_count integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_existing integer;
  v_count integer;
  v_min integer;
  v_max integer;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if p_activity_id is null or length(p_activity_id) < 1 or length(p_activity_id) > 100
     or p_ended_at_ms is null
     or p_summary is null
     or p_part_count is null or p_part_count < 1 then raise exception 'invalid archive metadata'; end if;

  select part_count into v_existing
    from public.account_activity_archives
    where user_id = v_uid and activity_id = p_activity_id;
  if v_existing is not null then
    if v_existing <> p_part_count then raise exception 'archive part count conflict'; end if;
    return true;
  end if;

  select count(*), min(part_index), max(part_index)
    into v_count, v_min, v_max
    from public.account_activity_archive_parts
    where user_id = v_uid and activity_id = p_activity_id;
  if v_count <> p_part_count or v_min <> 0 or v_max <> p_part_count - 1
     or exists (
       select 1 from public.account_activity_archive_parts
       where user_id = v_uid and activity_id = p_activity_id and part_index < 0
     ) then raise exception 'archive parts incomplete'; end if;

  insert into public.account_activity_archives (user_id, activity_id, ended_at_ms, summary, part_count, published_at)
  values (v_uid, p_activity_id, p_ended_at_ms, p_summary, p_part_count, now())
  on conflict (user_id, activity_id) do nothing;
  return true;
end;
$$;
revoke all on function public.publish_own_activity_archive(text, bigint, jsonb, integer) from public, anon;
grant execute on function public.publish_own_activity_archive(text, bigint, jsonb, integer) to authenticated;
