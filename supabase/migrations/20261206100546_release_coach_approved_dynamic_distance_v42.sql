-- Records the owner release for exact coach-approved v4.2 packets; safe if already inserted.
with expected(goal_family,goal_distance_m,calendar_digest) as (
 values ('5k',5000,'42b10955311d413ad84a801312bca5db4d753721bf36ca704c8ca33798d402f6'),
 ('10k',10000,'81ce3b7d1e4ba153e9451e946dc678b6f332e2b221bcb9c14ada39298151baa2'),
 ('half_marathon',21097,'9ee3104467c3240bca79042bcf5d9b114ddf600ee9e787b841e6b26f388cc762'),
 ('marathon',42195,'ce4aad5e612de2ac2f45db823ae61c61b2b192b2333d685b6c497ab5b536f0f6')
), exact as (
 select distinct on (e.goal_distance_m) e.goal_family,e.goal_distance_m,e.calendar_digest,
   p.id as packet_id,p.sha256_digest as packet_digest,p.content->>'policyId' as policy_id,p.version as policy_version
 from expected e
 join public.policy_review_packets p on p.goal_distance_m=e.goal_distance_m and p.version='4.2.0-draft'
   and p.content->>'calendarDigest'=e.calendar_digest
 join public.policy_review_packet_approvals a on a.packet_id=p.id and a.packet_digest=p.sha256_digest
 order by e.goal_distance_m,p.created_at desc
)
insert into public.dynamic_distance_pace_releases
(goal_family,goal_distance_m,policy_id,policy_version,packet_id,packet_digest,calendar_digest)
select goal_family,goal_distance_m,policy_id,policy_version,packet_id,packet_digest,calendar_digest from exact
on conflict (goal_family) do nothing;
do $$ begin
 if (select count(*) from public.dynamic_distance_pace_releases
     where (goal_family,calendar_digest) in (
       ('5k','42b10955311d413ad84a801312bca5db4d753721bf36ca704c8ca33798d402f6'),
       ('10k','81ce3b7d1e4ba153e9451e946dc678b6f332e2b221bcb9c14ada39298151baa2'),
       ('half_marathon','9ee3104467c3240bca79042bcf5d9b114ddf600ee9e787b841e6b26f388cc762'),
       ('marathon','ce4aad5e612de2ac2f45db823ae61c61b2b192b2333d685b6c497ab5b536f0f6')
     )) <> 4 then raise exception 'all four exact coach-approved v4.2 releases required'; end if;
end $$;
