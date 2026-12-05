-- Run only on the dedicated local torto_chat_dev database, never on hosted Supabase.
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
  if not exists(select 1 from pg_roles where rolname='torto_chat_api') then create role torto_chat_api login; end if;
end $$;
grant service_role to torto_chat_api;
grant usage on schema public,auth to service_role,authenticated;
grant insert on auth.users to service_role;
