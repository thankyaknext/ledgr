-- =============================================================================
-- A problem reported on a daily checklist blocks the lathe until a supervisor
-- clears it with a note. Clearing is the only change ever allowed to a signed
-- checklist, and it is audited.
-- =============================================================================

alter table public.machine_checks
  add column cleared_by uuid references public.profiles (id),
  add column cleared_at timestamptz,
  add column clear_note text check (clear_note is null or char_length(clear_note) between 3 and 1000),
  add column updated_at timestamptz not null default now(),
  add column updated_by uuid,
  add constraint machine_checks_clear_consistent check ((cleared_at is null) = (cleared_by is null) and (cleared_at is null) = (clear_note is null));

create trigger machine_checks_touch before update on public.machine_checks for each row execute function app.touch_updated_at();
create trigger machine_checks_audit after update or delete on public.machine_checks for each row execute function app.audit_row();

create or replace function public.clear_machine_check(p_check uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.machine_checks;
  v_dept text;
begin
  select * into c from public.machine_checks where id = p_check for update;
  if c.id is null then
    raise exception 'Checklist not found' using errcode = 'P0002';
  end if;
  select department into v_dept from public.machines where id = c.machine_id;
  if not app.has_min_role(c.organization_id, 'supervisor') or not app.in_department(c.organization_id, v_dept) then
    raise exception 'Only a supervisor can clear a reported problem' using errcode = '42501';
  end if;
  if not c.has_issue then
    raise exception 'This checklist has no problem to clear' using errcode = '23514';
  end if;
  if c.cleared_at is not null then
    raise exception 'This problem was already cleared' using errcode = 'P0001';
  end if;
  if p_note is null or char_length(trim(p_note)) < 3 then
    raise exception 'Say what was done before clearing the machine' using errcode = '23514';
  end if;
  perform set_config('app.audit_reason', 'Cleared to run: ' || trim(p_note), true);
  update public.machine_checks
     set cleared_by = auth.uid(), cleared_at = now(), clear_note = trim(p_note)
   where id = p_check;
end;
$$;
revoke all on function public.clear_machine_check(uuid, text) from public, anon;
grant execute on function public.clear_machine_check(uuid, text) to authenticated;

-- Enforcement: today's checklist must exist and have no uncleared problem.
create or replace function app.require_machine_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_check public.machine_checks;
begin
  if auth.uid() is null or new.department <> 'turning' then
    return new; -- service-role jobs and other departments
  end if;
  if new.machine_id is null then
    raise exception 'Choose the machine you ran.' using errcode = 'P0001';
  end if;
  select name into v_name from public.machines where id = new.machine_id;
  select * into v_check from public.machine_checks c
   where c.organization_id = new.organization_id and c.machine_id = new.machine_id
     and c.check_date = app.org_today(new.organization_id);
  if v_check.id is null then
    raise exception 'Do the daily checklist for % before logging pieces on it.', coalesce(v_name, 'this machine')
      using errcode = 'P0001';
  end if;
  if v_check.has_issue and v_check.cleared_at is null then
    raise exception '% has a problem reported on today''s checklist. A supervisor must clear it before it runs.', coalesce(v_name, 'This machine')
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
