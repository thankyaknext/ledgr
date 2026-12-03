-- =============================================================================
-- Machine availability: available (active) / crashed / down for maintenance.
-- Anyone in the machine's department can take it out of service; only a
-- supervisor can put it back to available. Out-of-service machines can't have
-- pieces logged against them. Every change is recorded and audited.
-- =============================================================================

update public.machines set status = 'maintenance' where status = 'down'; -- legacy value

alter table public.machines
  add column status_note text check (status_note is null or char_length(status_note) <= 500),
  add column status_changed_by uuid references public.profiles (id),
  add column status_changed_at timestamptz;

drop trigger if exists machines_audit on public.machines;
create trigger machines_audit after update or delete on public.machines for each row execute function app.audit_row();

create or replace function public.set_machine_status(p_machine uuid, p_status public.machine_status, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.machines;
begin
  select * into m from public.machines where id = p_machine for update;
  if m.id is null or not app.is_member(m.organization_id) or not app.in_department(m.organization_id, m.department) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_status not in ('active', 'crashed', 'maintenance') then
    raise exception 'Use Admin → Machines to retire a machine' using errcode = '23514';
  end if;
  if p_status = 'active' and m.status <> 'active' and not app.has_min_role(m.organization_id, 'supervisor') then
    raise exception 'Only a supervisor can put a machine back to available' using errcode = '42501';
  end if;
  if p_status in ('crashed', 'maintenance') and char_length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'Say what happened' using errcode = '23514';
  end if;
  perform set_config('app.audit_reason', coalesce(nullif(trim(p_note), ''), 'Status changed'), true);
  update public.machines
     set status = p_status,
         status_note = nullif(trim(coalesce(p_note, '')), ''),
         status_changed_by = auth.uid(),
         status_changed_at = now()
   where id = p_machine;
end;
$$;
revoke all on function public.set_machine_status(uuid, public.machine_status, text) from public, anon;
grant execute on function public.set_machine_status(uuid, public.machine_status, text) to authenticated;

-- No pieces on a machine that is crashed or down for maintenance (any department).
create or replace function app.require_machine_available()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.machines;
begin
  if auth.uid() is null or new.machine_id is null then
    return new;
  end if;
  select * into m from public.machines where id = new.machine_id;
  if m.status = 'crashed' then
    raise exception '% is marked Crashed. A supervisor must set it back to Available before it runs.', m.name using errcode = 'P0001';
  elsif m.status in ('maintenance', 'down') then
    raise exception '% is down for maintenance. A supervisor must set it back to Available before it runs.', m.name using errcode = 'P0001';
  elsif m.status = 'retired' then
    raise exception '% is retired.', m.name using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger production_logs_require_available before insert on public.production_logs
  for each row execute function app.require_machine_available();
