-- Coach policy review: server-authored immutable packets and immutable coach approvals.
-- Role assignment and packet authoring are server-owned; the only client write is the
-- SECURITY DEFINER approval RPC. Clients may read packets/approvals and their own coach
-- membership, but have no direct insert/update/delete privileges.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.coach_role_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.policy_review_packets (
  id uuid primary key default gen_random_uuid(),
  goal_distance_m integer not null check (goal_distance_m between 1000 and 100000),
  version text not null check (char_length(version) between 1 and 100),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  sha256_digest text not null check (sha256_digest ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  constraint policy_review_packets_sha256_matches_content check (
    encode(extensions.digest(content::text, 'sha256'), 'hex') = sha256_digest
  ),
  constraint policy_review_packets_id_digest_key unique (id, sha256_digest)
);

create index if not exists policy_review_packets_by_goal_distance
  on public.policy_review_packets (goal_distance_m, created_at desc);

create table if not exists public.policy_review_packet_approvals (
  id uuid primary key default gen_random_uuid(),
  coach_user_id uuid not null references auth.users(id) on delete cascade,
  packet_id uuid not null,
  packet_digest text not null check (packet_digest ~ '^[0-9a-f]{64}$'),
  notes text check (notes is null or char_length(notes) <= 4000),
  approved_at timestamptz not null default now(),
  constraint policy_review_packet_approvals_packet_fkey
    foreign key (packet_id, packet_digest)
    references public.policy_review_packets (id, sha256_digest),
  constraint policy_review_packet_approvals_one_per_coach unique (packet_id, coach_user_id)
);

alter table public.coach_role_members enable row level security;
alter table public.policy_review_packets enable row level security;
alter table public.policy_review_packet_approvals enable row level security;

-- A runner may only discover their own coach membership; the server assigns it.
create policy "coach_role_members_select_own" on public.coach_role_members
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "policy_review_packets_select_authenticated" on public.policy_review_packets
  for select to authenticated using (true);

create policy "policy_review_packet_approvals_select_authenticated" on public.policy_review_packet_approvals
  for select to authenticated using (true);

-- Immutability applies to every role, including the server role that authors packets.
create or replace function public.reject_policy_review_mutation()
returns trigger language plpgsql set search_path = public as $$
begin
  raise exception '% is immutable', tg_table_name;
end;
$$;

drop trigger if exists policy_review_packets_immutable on public.policy_review_packets;
create trigger policy_review_packets_immutable before update or delete on public.policy_review_packets
  for each row execute function public.reject_policy_review_mutation();

drop trigger if exists policy_review_packet_approvals_immutable on public.policy_review_packet_approvals;
create trigger policy_review_packet_approvals_immutable before update or delete on public.policy_review_packet_approvals
  for each row execute function public.reject_policy_review_mutation();

-- A coach approves only an existing packet whose stored digest exactly matches the
-- digest they reviewed. Returns the existing approval on retry.
create or replace function public.approve_policy_review_packet(
  p_packet_id uuid,
  p_packet_digest text,
  p_notes text default null
)
returns public.policy_review_packet_approvals
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_packet public.policy_review_packets;
  v_approval public.policy_review_packet_approvals;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if p_packet_id is null
     or p_packet_digest is null
     or p_packet_digest !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid packet reference';
  end if;
  if p_notes is not null and char_length(p_notes) > 4000 then
    raise exception 'notes too long';
  end if;
  if not exists (select 1 from public.coach_role_members where user_id = v_uid) then
    raise exception 'coach role required';
  end if;

  select * into v_packet from public.policy_review_packets where id = p_packet_id;
  if not found then raise exception 'packet not found'; end if;
  if v_packet.sha256_digest <> p_packet_digest then raise exception 'packet digest mismatch'; end if;

  insert into public.policy_review_packet_approvals (coach_user_id, packet_id, packet_digest, notes)
  values (v_uid, v_packet.id, v_packet.sha256_digest, nullif(trim(p_notes), ''))
  on conflict (packet_id, coach_user_id) do nothing
  returning * into v_approval;

  if not found then
    select * into v_approval
      from public.policy_review_packet_approvals
      where packet_id = v_packet.id and coach_user_id = v_uid;
  end if;
  return v_approval;
end;
$$;

revoke all on public.coach_role_members, public.policy_review_packets, public.policy_review_packet_approvals
  from public, anon, authenticated;
grant select on public.coach_role_members, public.policy_review_packets, public.policy_review_packet_approvals
  to authenticated;

revoke all on function public.reject_policy_review_mutation() from public, anon, authenticated;
revoke all on function public.approve_policy_review_packet(uuid, text, text) from public, anon;
grant execute on function public.approve_policy_review_packet(uuid, text, text) to authenticated;
