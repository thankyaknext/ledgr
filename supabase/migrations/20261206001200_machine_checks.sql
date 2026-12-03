-- =============================================================================
-- Daily machine checklist (pre-run checks), signed off by the operator.
-- A turning machine cannot have pieces logged against it until today's
-- checklist for that machine is signed. Signed checklists are immutable.
-- =============================================================================

-- Today's date in the organization's timezone.
create or replace function app.org_today(p_org uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone coalesce(
    (select s.timezone from public.org_settings s where s.organization_id = p_org), 'UTC'))::date
$$;
grant execute on function app.org_today(uuid) to authenticated, service_role;

create table public.machine_checks (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  machine_id      uuid not null,
  check_date      date not null,
  -- [{ "key": "coolant", "label": "Coolant", "status": "ok" | "fixed" | "issue" }, ...]
  items           jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  has_issue       boolean generated always as (items @> '[{"status": "issue"}]') stored,
  notes           text check (notes is null or char_length(notes) <= 1000),
  checked_by      uuid not null default auth.uid() references public.profiles (id),
  checked_at      timestamptz not null default now(),
  idempotency_key text,
  created_at      timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, machine_id, check_date),
  unique (organization_id, idempotency_key),
  foreign key (organization_id, machine_id) references public.machines (organization_id, id) on delete cascade,
  check (not (items @> '[{"status": "issue"}]') or char_length(trim(coalesce(notes, ''))) >= 3),
  check (not (items @> '[{"status": null}]'))
);
create index machine_checks_date_idx on public.machine_checks (organization_id, check_date desc);

-- Who and when come from the server. Only service-role jobs (seed) may backdate.
create or replace function app.machine_check_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.checked_by := auth.uid();
    new.checked_at := now();
    new.check_date := app.org_today(new.organization_id);
  elsif new.check_date is null then
    new.check_date := app.org_today(new.organization_id);
  end if;
  if exists (
    select 1 from jsonb_array_elements(new.items) e
     where coalesce(e ->> 'status', '') not in ('ok', 'fixed', 'issue')
  ) then
    raise exception 'Every check needs an answer' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger machine_checks_guard before insert on public.machine_checks
  for each row execute function app.machine_check_guard();

alter table public.machine_checks enable row level security;
create policy machine_checks_select on public.machine_checks for select to authenticated
  using (app.is_member(organization_id));
create policy machine_checks_insert on public.machine_checks for insert to authenticated
  with check (
    checked_by = auth.uid()
    and exists (select 1 from public.machines m
                 where m.organization_id = machine_checks.organization_id and m.id = machine_id
                   and app.in_department(m.organization_id, m.department)));
-- No update or delete policies: a signed checklist is a record, not a draft.
grant select, insert on public.machine_checks to authenticated;
grant all on public.machine_checks to service_role;

-- -----------------------------------------------------------------------------
-- Enforcement: turning pieces need today's signed checklist for that machine.
-- -----------------------------------------------------------------------------
create or replace function app.require_machine_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if auth.uid() is null or new.department <> 'turning' then
    return new; -- service-role jobs and other departments
  end if;
  if new.machine_id is null then
    raise exception 'Choose the machine you ran.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.machine_checks c
     where c.organization_id = new.organization_id and c.machine_id = new.machine_id
       and c.check_date = app.org_today(new.organization_id)
  ) then
    select name into v_name from public.machines where id = new.machine_id;
    raise exception 'Do the daily checklist for % before logging pieces on it.', coalesce(v_name, 'this machine')
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger production_logs_require_check before insert on public.production_logs
  for each row execute function app.require_machine_check();
