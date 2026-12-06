-- Synthetic fixtures only; everything in this verification is rolled back.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002') on conflict do nothing;
do $$ declare result jsonb; i integer; begin
  result := public.reserve_coach_chat('00000000-0000-4000-8000-000000000001','test_conversation','test_request',repeat('a',64),'test','{}');
  assert result->>'kind'='reserved', 'first request was not reserved';
  result := public.reserve_coach_chat('00000000-0000-4000-8000-000000000001','test_conversation','test_request',repeat('a',64),'test','{}');
  assert result->>'kind'='running', 'duplicate started another request';
  result := public.reserve_coach_chat('00000000-0000-4000-8000-000000000001','test_conversation','test_request',repeat('b',64),'changed','{}');
  assert result->>'kind'='conflict', 'changed idempotency input accepted';
  for i in 2..40 loop
    result := public.reserve_coach_chat('00000000-0000-4000-8000-000000000001','test_conversation','test_'||i,repeat('a',64),'test','{}');
    assert result->>'kind'='reserved', 'quota ended before configured limit';
  end loop;
  result := public.reserve_coach_chat('00000000-0000-4000-8000-000000000001','test_conversation','test_excess',repeat('a',64),'test','{}');
  assert result->>'kind'='quota', 'quota bypassed';
  result := public.reserve_coach_chat('00000000-0000-4000-8000-000000000002','other_conversation','other_request',repeat('a',64),'private','{}');
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ declare count_rows integer; begin
  select count(*) into count_rows from public.coach_chat_requests;
  assert count_rows=40, 'RLS exposed another account';
  begin
    perform public.reserve_coach_chat('00000000-0000-4000-8000-000000000002','forged','forged',repeat('a',64),'forged','{}');
    raise exception 'authenticated role could reserve for another owner';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select public.delete_coach_chat('00000000-0000-4000-8000-000000000001','test_conversation');
do $$ declare result jsonb; begin
  assert not exists(select 1 from public.coach_chat_requests where user_id='00000000-0000-4000-8000-000000000001' and (message is not null or evidence is not null or answer is not null)), 'deletion retained private content';
  result := public.reserve_coach_chat('00000000-0000-4000-8000-000000000001','test_conversation','late_request',repeat('a',64),'late','{}');
  assert result->>'kind'='deleted', 'deleted conversation resurrected';
  perform public.purge_coach_chat('00000000-0000-4000-8000-000000000002');
  assert not exists(select 1 from public.coach_chat_requests where user_id='00000000-0000-4000-8000-000000000002' and (message is not null or evidence is not null or answer is not null)), 'account cleanup retained chat content';
  assert exists(select 1 from public.coach_chat_quota where user_id='00000000-0000-4000-8000-000000000002' and used=1), 'content deletion reset quota';
  delete from auth.users where id='00000000-0000-4000-8000-000000000002';
  assert not exists(select 1 from public.coach_chat_requests where user_id='00000000-0000-4000-8000-000000000002'), 'account deletion did not cascade';
end $$;
rollback;
select 'PASS: quota, idempotency, RLS, deletion and account cascade' as verification;
