-- Server-authored v4.2 pace-revision release. No release rows are created here.
-- A coach must approve each exact v4.2 packet, then the owner may insert its release row.
create table public.dynamic_distance_pace_releases (
  goal_family text primary key check (goal_family in ('5k','10k','half_marathon','marathon')),
  goal_distance_m integer not null unique,
  policy_id text not null,
  policy_version text not null check (policy_version = '4.2.0-draft'),
  packet_id uuid not null,
  packet_digest text not null,
  calendar_digest text not null check (calendar_digest ~ '^[0-9a-f]{64}$'),
  released_at timestamptz not null default now(),
  foreign key (packet_id, packet_digest) references public.policy_review_packets (id, sha256_digest)
);

alter table public.dynamic_distance_pace_releases enable row level security;
revoke all on public.dynamic_distance_pace_releases from public, anon, authenticated;
grant select on public.dynamic_distance_pace_releases to authenticated;
create policy dynamic_distance_pace_releases_read_signed_in on public.dynamic_distance_pace_releases
  for select to authenticated using ((select auth.uid()) is not null);

create function public.verify_dynamic_distance_pace_release()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.policy_review_packets p
    join public.policy_review_packet_approvals a on a.packet_id=p.id and a.packet_digest=p.sha256_digest
    where p.id=new.packet_id and p.sha256_digest=new.packet_digest
      and p.goal_distance_m=new.goal_distance_m and p.version=new.policy_version
      and p.content->>'calendarDigest'=new.calendar_digest
  ) then raise exception 'exact v4.2 packet approval required'; end if;
  return new;
end;
$$;
create trigger dynamic_distance_pace_release_approval before insert on public.dynamic_distance_pace_releases
  for each row execute function public.verify_dynamic_distance_pace_release();
create trigger dynamic_distance_pace_release_immutable before update or delete on public.dynamic_distance_pace_releases
  for each row execute function public.reject_policy_review_mutation();
revoke all on function public.verify_dynamic_distance_pace_release() from public, anon, authenticated;
