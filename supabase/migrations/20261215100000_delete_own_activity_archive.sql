-- Delete a published activity archive and all of its parts atomically. The
-- client can only request deletion for auth.uid(); it cannot supply an owner.
create table if not exists public.account_activity_archive_deletions (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id text not null,
  deleted_at timestamptz not null default now(),
  primary key (user_id, activity_id)
);
alter table public.account_activity_archive_deletions enable row level security;
create policy "activity_archive_deletions_select_own" on public.account_activity_archive_deletions
  for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.account_activity_archive_deletions from anon, authenticated;
grant select on public.account_activity_archive_deletions to authenticated;

drop policy if exists "activity_archive_parts_insert_own" on public.account_activity_archive_parts;
create policy "activity_archive_parts_insert_own" on public.account_activity_archive_parts for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and not exists (select 1 from public.account_activity_archives a where a.user_id = (select auth.uid()) and a.activity_id = account_activity_archive_parts.activity_id)
    and not exists (select 1 from public.account_activity_archive_deletions d where d.user_id = (select auth.uid()) and d.activity_id = account_activity_archive_parts.activity_id)
  );

-- Direct part inserts are the archive upload path. Take the same transaction
-- lock as publish/delete so an upload cannot slip parts in after deletion.
create or replace function public.guard_own_activity_archive_part_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or new.user_id <> v_uid then raise exception 'activity owner does not match authenticated user'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || new.activity_id, 0));
  if exists (select 1 from public.account_activity_archive_deletions d where d.user_id = v_uid and d.activity_id = new.activity_id) then
    raise exception 'activity archive was deleted';
  end if;
  if exists (select 1 from public.account_activity_archives a where a.user_id = v_uid and a.activity_id = new.activity_id) then
    raise exception 'activity archive is already published';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_own_activity_archive_part_insert() from public, anon, authenticated;
drop trigger if exists guard_own_activity_archive_part_insert on public.account_activity_archive_parts;
create trigger guard_own_activity_archive_part_insert
  before insert on public.account_activity_archive_parts
  for each row execute function public.guard_own_activity_archive_part_insert();

create or replace function public.delete_own_activity_archive(p_expected_owner uuid, p_activity_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if p_expected_owner is null or p_expected_owner <> v_uid then raise exception 'activity owner does not match authenticated user'; end if;
  if p_activity_id is null or length(p_activity_id) < 1 or length(p_activity_id) > 100 then
    raise exception 'invalid activity id';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_activity_id, 0));
  insert into public.account_activity_archive_deletions(user_id, activity_id)
    values (v_uid, p_activity_id) on conflict (user_id, activity_id) do nothing;
  delete from public.account_activity_archives
    where user_id = v_uid and activity_id = p_activity_id;
  delete from public.account_activity_archive_parts
    where user_id = v_uid and activity_id = p_activity_id;
  return true;
end;
$$;
revoke all on function public.delete_own_activity_archive(uuid, text) from public, anon;
grant execute on function public.delete_own_activity_archive(uuid, text) to authenticated;

-- Older clients can still invoke the one-argument form; it remains bound to
-- auth.uid() and delegates to the same owner check and advisory lock.
create or replace function public.delete_own_activity_archive(p_activity_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.delete_own_activity_archive(auth.uid(), p_activity_id);
end;
$$;
revoke all on function public.delete_own_activity_archive(text) from public, anon;
grant execute on function public.delete_own_activity_archive(text) to authenticated;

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
  if p_activity_id is null or length(p_activity_id) < 1 or length(p_activity_id) > 100 then raise exception 'invalid activity id'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_activity_id, 0));
  if exists (select 1 from public.account_activity_archive_deletions where user_id = v_uid and activity_id = p_activity_id) then
    raise exception 'activity archive was deleted';
  end if;
  if p_ended_at_ms is null or p_summary is null or p_part_count is null or p_part_count < 1 then
    raise exception 'invalid archive metadata';
  end if;
  select part_count into v_existing from public.account_activity_archives where user_id = v_uid and activity_id = p_activity_id;
  if v_existing is not null then
    if v_existing <> p_part_count then raise exception 'archive part count conflict'; end if;
    return true;
  end if;
  select count(*), min(part_index), max(part_index) into v_count, v_min, v_max
    from public.account_activity_archive_parts where user_id = v_uid and activity_id = p_activity_id;
  if v_count <> p_part_count or v_min <> 0 or v_max <> p_part_count - 1 then raise exception 'archive parts incomplete'; end if;
  insert into public.account_activity_archives (user_id, activity_id, ended_at_ms, summary, part_count, published_at)
    values (v_uid, p_activity_id, p_ended_at_ms, p_summary, p_part_count, now())
    on conflict (user_id, activity_id) do nothing;
  return true;
end;
$$;
revoke all on function public.publish_own_activity_archive(text, bigint, jsonb, integer) from public, anon;
grant execute on function public.publish_own_activity_archive(text, bigint, jsonb, integer) to authenticated;
