-- Failed sign-in tracking for friendly lockout messaging, on top of Supabase
-- Auth's own per-IP rate limits. Service role only (no RLS policies).
create table public.auth_failures (
  id         bigint generated always as identity primary key,
  key_hash   text not null,      -- sha256 of the lower-cased email (never the email itself)
  ip         inet,
  created_at timestamptz not null default now()
);
create index auth_failures_key_idx on public.auth_failures (key_hash, created_at desc);
alter table public.auth_failures enable row level security;

-- Returns seconds remaining in a lockout (0 = not locked). 8 failures / 15 min.
create or replace function public.auth_lockout_seconds(p_key_hash text)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select case when count(*) >= 8
    then greatest(0, ceil(extract(epoch from (min(created_at) filter (where rn <= 8) + interval '15 minutes' - now())))::int)
    else 0 end
  from (
    select created_at, row_number() over (order by created_at desc) as rn
      from public.auth_failures
     where key_hash = p_key_hash and created_at > now() - interval '15 minutes'
  ) x
$$;

create or replace function public.record_auth_failure(p_key_hash text, p_ip inet)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.auth_failures (key_hash, ip) values (p_key_hash, p_ip);
  delete from public.auth_failures where created_at < now() - interval '1 day';
$$;

create or replace function public.clear_auth_failures(p_key_hash text)
returns void
language sql
security definer
set search_path = ''
as $$ delete from public.auth_failures where key_hash = p_key_hash $$;

revoke all on function public.auth_lockout_seconds(text) from public, anon, authenticated;
revoke all on function public.record_auth_failure(text, inet) from public, anon, authenticated;
revoke all on function public.clear_auth_failures(text) from public, anon, authenticated;
grant execute on function public.auth_lockout_seconds(text) to service_role;
grant execute on function public.record_auth_failure(text, inet) to service_role;
grant execute on function public.clear_auth_failures(text) to service_role;
