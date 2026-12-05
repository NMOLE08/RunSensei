-- A complete, account-scoped snapshot is published only after every chunk is uploaded.
-- Chunks include plans, activity, and raw GPS rows; no service credential is used by the app.
create table if not exists public.account_backup_chunks (
  user_id uuid not null references auth.users(id) on delete cascade,
  backup_id text not null,
  chunk_index integer not null check (chunk_index >= 0),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, backup_id, chunk_index)
);

create table if not exists public.account_backup_manifests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  backup_id text not null,
  generation integer not null check (generation > 0),
  chunk_count integer not null check (chunk_count >= 0),
  schema_version integer not null check (schema_version = 1),
  created_at timestamptz not null default now()
);

create index if not exists account_backup_chunks_recent on public.account_backup_chunks (user_id, created_at desc);
alter table public.account_backup_chunks enable row level security;
alter table public.account_backup_manifests enable row level security;

create policy "backup_chunks_select_own" on public.account_backup_chunks for select to authenticated using ((select auth.uid()) = user_id);
create policy "backup_chunks_insert_own" on public.account_backup_chunks for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "backup_chunks_update_own" on public.account_backup_chunks for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "backup_chunks_delete_own" on public.account_backup_chunks for delete to authenticated using ((select auth.uid()) = user_id);
create policy "backup_manifests_select_own" on public.account_backup_manifests for select to authenticated using ((select auth.uid()) = user_id);
create policy "backup_manifests_insert_own" on public.account_backup_manifests for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "backup_manifests_update_own" on public.account_backup_manifests for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "backup_manifests_delete_own" on public.account_backup_manifests for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.account_backup_chunks, public.account_backup_manifests from anon;
grant select, insert, update, delete on public.account_backup_chunks, public.account_backup_manifests to authenticated;

create or replace function public.publish_own_account_backup(p_backup_id text, p_expected_generation integer, p_chunk_count integer)
returns integer language plpgsql security invoker set search_path = public as $$
declare new_generation integer;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_backup_id is null or length(p_backup_id) < 12 or length(p_backup_id) > 100
     or p_expected_generation is null or p_expected_generation < 0
     or p_chunk_count is null or p_chunk_count < 1 then raise exception 'invalid backup metadata'; end if;
  if (select count(*) from public.account_backup_chunks where user_id = auth.uid() and backup_id = p_backup_id) <> p_chunk_count
     or (select min(chunk_index) from public.account_backup_chunks where user_id = auth.uid() and backup_id = p_backup_id) <> 0
     or (select max(chunk_index) from public.account_backup_chunks where user_id = auth.uid() and backup_id = p_backup_id) <> p_chunk_count - 1
     then raise exception 'backup chunks incomplete'; end if;
  insert into public.account_backup_manifests (user_id, backup_id, generation, chunk_count, schema_version)
  values (auth.uid(), p_backup_id, p_expected_generation + 1, p_chunk_count, 1)
  on conflict (user_id) do update set backup_id = excluded.backup_id,
    generation = account_backup_manifests.generation + 1,
    chunk_count = excluded.chunk_count, schema_version = 1, created_at = now()
  where account_backup_manifests.generation = p_expected_generation
  returning generation into new_generation;
  if new_generation is null then raise exception 'backup generation conflict'; end if;
  return new_generation;
end;
$$;
revoke all on function public.publish_own_account_backup(text, integer, integer) from public, anon;
grant execute on function public.publish_own_account_backup(text, integer, integer) to authenticated;
