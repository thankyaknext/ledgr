-- =============================================================================
-- Explicit table privileges for the API roles.
--
-- Hosted Supabase projects can be created with "automatically expose new
-- tables" turned off, in which case tables get no privileges for the API
-- roles. Grant them explicitly so the app works either way. Row Level
-- Security still decides which rows each user can see or change; anon has no
-- policies, so it sees nothing.
-- =============================================================================
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Tables and views created later by the migration owner get the same.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;

-- RPCs the app calls with the user's session (each still checks permissions itself).
grant execute on function public.log_production(jsonb) to authenticated;
grant execute on function public.search_jobs(uuid, text, boolean, int) to authenticated;
grant execute on function public.flag_stale_time_entries(uuid) to authenticated, service_role;
grant execute on function public.init_organization_defaults(uuid) to service_role;
grant execute on function public.bootstrap_organization(uuid, text, text, text) to service_role;
grant execute on function public.auth_lockout_seconds(text) to service_role;
grant execute on function public.record_auth_failure(text, inet) to service_role;
grant execute on function public.clear_auth_failures(text) to service_role;
