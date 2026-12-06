-- Owner release of the four exact v4.1 coach-approved distance packets.
-- Runner clients can read release evidence but cannot author or edit it.
create table public.dynamic_distance_releases (
  goal_family text primary key check (goal_family in ('5k','10k','half_marathon','marathon')),
  goal_distance_m integer not null unique,
  policy_id text not null,
  policy_version text not null,
  packet_id uuid not null,
  packet_digest text not null,
  released_at timestamptz not null default now(),
  foreign key (packet_id, packet_digest) references public.policy_review_packets (id, sha256_digest)
);

alter table public.dynamic_distance_releases enable row level security;
revoke all on public.dynamic_distance_releases from public, anon, authenticated;
grant select on public.dynamic_distance_releases to authenticated;
create policy dynamic_distance_releases_read_signed_in on public.dynamic_distance_releases
  for select to authenticated using ((select auth.uid()) is not null);

create function public.verify_dynamic_distance_release()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.policy_review_packets p
    join public.policy_review_packet_approvals a on a.packet_id=p.id and a.packet_digest=p.sha256_digest
    where p.id=new.packet_id and p.sha256_digest=new.packet_digest
      and p.goal_distance_m=new.goal_distance_m and p.version=new.policy_version
  ) then raise exception 'exact packet approval required'; end if;
  return new;
end;
$$;
create trigger dynamic_distance_release_approval before insert on public.dynamic_distance_releases
  for each row execute function public.verify_dynamic_distance_release();
create trigger dynamic_distance_release_immutable before update or delete on public.dynamic_distance_releases
  for each row execute function public.reject_policy_review_mutation();
revoke all on function public.verify_dynamic_distance_release() from public, anon, authenticated;

insert into public.dynamic_distance_releases (goal_family,goal_distance_m,policy_id,policy_version,packet_id,packet_digest)
select x.goal_family,x.goal_distance_m,x.policy_id,p.version,p.id,p.sha256_digest
from (values
 ('5k',5000,'runsensei.event_distance_successor.5k','0d97d80367e15e3c1ce24ad66e8bf6df8909dab6584eb23bc96d7699ff7c04b3'),
 ('10k',10000,'runsensei.event_distance_successor.10k','d9d1a40f46ad2734d4c864aa415c7a84b6d65748af1e991de93dea8c97f10639'),
 ('half_marathon',21097,'runsensei.event_distance_successor.half_marathon','3a83ec27e058e6479856c473be9f9d6b2ae3df7aef1b6fc8c7bef9bcffd29d77'),
 ('marathon',42195,'runsensei.event_distance_successor.marathon','bce8be7d022ca25f15b6d64e32b9e47e609e23f92a39403eb7e41e976e9ebfde')
) as x(goal_family,goal_distance_m,policy_id,digest)
join public.policy_review_packets p on p.goal_distance_m=x.goal_distance_m and p.version='4.1.0-draft' and p.sha256_digest=x.digest
where exists(select 1 from public.policy_review_packet_approvals a where a.packet_id=p.id and a.packet_digest=p.sha256_digest);
