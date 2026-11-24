-- =============================================================================
-- Turning: tools & inserts, setups (immutable, versioned by clone), shims,
-- inspection plans & records.
-- =============================================================================

create type public.tool_operation as enum ('od_rough', 'od_finish', 'face', 'groove', 'thread', 'bore', 'drill', 'cut_off', 'other');
create type public.insert_change_reason as enum ('planned', 'worn', 'chipped', 'broken', 'tolerance_drift', 'other');
create type public.insert_change_kind as enum ('new_insert', 'index');
create type public.setup_status as enum ('draft', 'final');
create type public.shim_location as enum ('tool_height', 'center_height', 'holder', 'fixture', 'chuck_jaws', 'other');
create type public.inspection_type as enum ('first_run', 'tight_tolerance');
create type public.inspection_result as enum ('pass', 'warn', 'fail');

-- ---------------------------------------------------------------------------
-- Tools & inserts
-- ---------------------------------------------------------------------------
create table public.tools (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  machine_id      uuid,
  station         text not null check (char_length(station) between 1 and 20),
  description     text not null check (char_length(description) between 1 and 120),
  holder          text,
  operation       public.tool_operation not null default 'other',
  default_insert  text,
  edges_per_insert int not null default 1 check (edges_per_insert between 1 and 12),
  expected_life_pieces int check (expected_life_pieces > 0),
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  created_by      uuid default auth.uid(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, id),
  foreign key (organization_id, machine_id) references public.machines (organization_id, id)
);
create unique index tools_station_uniq on public.tools (organization_id, coalesce(machine_id, '00000000-0000-0000-0000-000000000000'::uuid), station) where active;

create table public.insert_changes (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  tool_id         uuid not null,
  machine_id      uuid,
  work_order_id   uuid,
  part_id         uuid,
  changed_by      uuid not null default auth.uid() references public.profiles (id),
  changed_at      timestamptz not null default now(),
  kind            public.insert_change_kind not null default 'new_insert',
  insert_designation text not null check (char_length(insert_designation) between 1 and 60),
  grade           text,
  nose_radius     numeric(8,4) check (nose_radius >= 0),
  unit            public.length_unit not null default 'in',
  edge_number     int not null default 1 check (edge_number >= 1),
  edges_total     int not null default 1 check (edges_total >= 1),
  reason          public.insert_change_reason not null default 'planned',
  pieces_override int check (pieces_override >= 0),
  notes           text,
  idempotency_key text,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, id),
  unique (organization_id, idempotency_key),
  check (edge_number <= edges_total),
  check (changed_at <= now() + interval '5 minutes'),
  foreign key (organization_id, tool_id) references public.tools (organization_id, id),
  foreign key (organization_id, machine_id) references public.machines (organization_id, id),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, part_id) references public.parts (organization_id, id)
);
create index insert_changes_tool_idx on public.insert_changes (organization_id, tool_id, changed_at desc) where deleted_at is null;

-- Pieces run on each edge = turning pieces logged on that machine between this
-- change and the next change of the same tool (manual override wins).
create view public.insert_change_stats with (security_invoker = true) as
with ordered as (
  select ic.*,
         coalesce(ic.machine_id, t.machine_id) as effective_machine_id,
         lead(ic.changed_at) over (partition by ic.tool_id order by ic.changed_at) as next_changed_at
    from public.insert_changes ic
    join public.tools t on t.organization_id = ic.organization_id and t.id = ic.tool_id
   where ic.deleted_at is null
)
select o.id, o.organization_id, o.tool_id, o.effective_machine_id as machine_id, o.work_order_id, o.part_id,
       o.changed_by, o.changed_at, o.kind, o.insert_designation, o.grade, o.nose_radius, o.unit,
       o.edge_number, o.edges_total, o.reason, o.pieces_override, o.notes,
       o.next_changed_at,
       (o.next_changed_at is null) as is_current,
       coalesce(c.pieces, 0)::int as pieces_computed,
       coalesce(o.pieces_override, c.pieces, 0)::int as pieces_run
  from ordered o
  left join lateral (
    select sum(l.pieces)::int as pieces
      from public.production_logs l
     where l.organization_id = o.organization_id
       and l.department = 'turning'
       and l.deleted_at is null
       and l.machine_id = o.effective_machine_id
       and l.logged_at >= o.changed_at
       and l.logged_at < coalesce(o.next_changed_at, 'infinity'::timestamptz)
  ) c on true;

create view public.tool_life_stats with (security_invoker = true) as
select t.id as tool_id, t.organization_id, t.expected_life_pieces,
       count(s.id)::int as change_count,
       round(avg(s.pieces_run) filter (where not s.is_current))::int as avg_pieces_per_edge,
       case when count(s.id) filter (where not s.is_current and s.kind = 'new_insert') > 0 then
         round(sum(s.pieces_run) filter (where not s.is_current)::numeric
               / count(s.id) filter (where not s.is_current and s.kind = 'new_insert'))::int end as avg_pieces_per_insert,
       max(s.pieces_run) filter (where s.is_current) as current_pieces,
       max(s.changed_at) as last_changed_at,
       case
         when t.expected_life_pieces is null or max(s.pieces_run) filter (where s.is_current) is null then 'unknown'
         when max(s.pieces_run) filter (where s.is_current) >= t.expected_life_pieces then 'over'
         when max(s.pieces_run) filter (where s.is_current) >= 0.8 * t.expected_life_pieces then 'near'
         else 'ok'
       end as life_status
  from public.tools t
  left join public.insert_change_stats s on s.organization_id = t.organization_id and s.tool_id = t.id
 group by t.id, t.organization_id, t.expected_life_pieces;

-- ---------------------------------------------------------------------------
-- Setups
-- ---------------------------------------------------------------------------
create table public.setups (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  part_id         uuid not null,
  work_order_id   uuid not null,
  machine_id      uuid,
  part_number     text not null, -- denormalized for cross-work-order reuse search
  operation       text not null default 'OP10' check (char_length(operation) between 1 and 40),
  setup_date      date not null default current_date,
  set_up_by       uuid not null default auth.uid() references public.profiles (id),
  started_at      timestamptz,
  ended_at        timestamptz,
  unit            public.length_unit not null default 'in',
  chuck           text,
  jaw_type        text,
  jaw_bore_size   numeric(10,4),
  collet          text,
  tailstock       boolean not null default false,
  steady_rest     boolean not null default false,
  workholding_notes text,
  stick_out       numeric(10,4),
  stop_position   text,
  program_name    text,
  program_revision text,
  tool_layout     jsonb not null default '[]'::jsonb check (jsonb_typeof(tool_layout) = 'array'),
  notes           text,
  status          public.setup_status not null default 'draft',
  finalized_at    timestamptz,
  finalized_by    uuid,
  cloned_from_id  uuid,
  version         int not null default 1,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, id),
  check (ended_at is null or started_at is null or ended_at >= started_at),
  foreign key (organization_id, part_id) references public.parts (organization_id, id),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, machine_id) references public.machines (organization_id, id),
  foreign key (organization_id, cloned_from_id) references public.setups (organization_id, id)
);
create index setups_part_number_idx on public.setups (organization_id, part_number, created_at desc) where deleted_at is null;

alter table public.production_logs
  add constraint production_logs_setup_fk foreign key (organization_id, setup_id) references public.setups (organization_id, id);

create or replace function app.setup_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_pn text;
begin
  if tg_op = 'INSERT' then
    select p.part_number into v_pn from public.parts p where p.organization_id = new.organization_id and p.id = new.part_id;
    new.part_number := v_pn;
    if auth.uid() is not null then new.set_up_by := coalesce(new.set_up_by, auth.uid()); end if;
    if new.status = 'final' then
      new.finalized_at := now(); new.finalized_by := auth.uid();
    end if;
    return new;
  end if;
  if old.status = 'final' then
    -- Finalized setups are immutable; only a soft delete by a supervisor is allowed.
    if new.deleted_at is not null and old.deleted_at is null
       and (to_jsonb(new) - 'deleted_at' - 'updated_at' - 'updated_by') = (to_jsonb(old) - 'deleted_at' - 'updated_at' - 'updated_by') then
      return new;
    end if;
    raise exception 'This setup is finalized. Use "Reuse this setup" to make a new version.' using errcode = '42501';
  end if;
  if new.part_id <> old.part_id then
    select p.part_number into v_pn from public.parts p where p.organization_id = new.organization_id and p.id = new.part_id;
    new.part_number := v_pn;
  end if;
  if new.status = 'final' then
    new.finalized_at := now(); new.finalized_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger setups_guard before insert or update on public.setups for each row execute function app.setup_guard();
create trigger setups_touch before update on public.setups for each row execute function app.touch_updated_at();
create trigger setups_audit after update or delete on public.setups for each row execute function app.audit_row();

-- One-tap reuse: clone a setup into a new draft for the given job.
create or replace function public.clone_setup(p_setup uuid, p_work_order uuid, p_part uuid, p_machine uuid default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  src public.setups;
  v_id uuid;
  v_version int;
begin
  select * into src from public.setups where id = p_setup and deleted_at is null;
  if src.id is null then
    raise exception 'Setup not found' using errcode = 'P0002';
  end if;
  select coalesce(max(version), 0) + 1 into v_version from public.setups
   where organization_id = src.organization_id and part_number = src.part_number and operation = src.operation;
  insert into public.setups (
    organization_id, part_id, work_order_id, machine_id, part_number, operation, setup_date, set_up_by,
    started_at, unit, chuck, jaw_type, jaw_bore_size, collet, tailstock, steady_rest, workholding_notes,
    stick_out, stop_position, program_name, program_revision, tool_layout, notes, status, cloned_from_id, version)
  values (
    src.organization_id, p_part, p_work_order, coalesce(p_machine, src.machine_id), src.part_number, src.operation,
    current_date, auth.uid(), now(), src.unit, src.chuck, src.jaw_type, src.jaw_bore_size, src.collet,
    src.tailstock, src.steady_rest, src.workholding_notes, src.stick_out, src.stop_position, src.program_name,
    src.program_revision, src.tool_layout, src.notes, 'draft', src.id, v_version)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.clone_setup(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.clone_setup(uuid, uuid, uuid, uuid) to authenticated;

create table public.setup_photos (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  setup_id        uuid not null,
  storage_path    text not null,
  caption         text,
  uploaded_by     uuid not null default auth.uid() references public.profiles (id),
  created_at      timestamptz not null default now(),
  foreign key (organization_id, setup_id) references public.setups (organization_id, id) on delete cascade,
  check (storage_path like organization_id::text || '/%')
);

-- ---------------------------------------------------------------------------
-- Shims
-- ---------------------------------------------------------------------------
-- items: [{"thickness": 0.002, "quantity": 2}, ...]
create or replace function app.shim_stack_total(items jsonb)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select coalesce(sum((e ->> 'thickness')::numeric * (e ->> 'quantity')::int), 0)
    from jsonb_array_elements(items) e
$$;

create or replace function app.shim_items_valid(items jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(items) = 'array'
     and jsonb_array_length(items) between 1 and 20
     and not exists (
       select 1 from jsonb_array_elements(items) e
        where jsonb_typeof(e -> 'thickness') <> 'number' or jsonb_typeof(e -> 'quantity') <> 'number'
           or (e ->> 'thickness')::numeric <= 0 or (e ->> 'thickness')::numeric > 2
           or (e ->> 'quantity')::numeric < 1 or (e ->> 'quantity')::numeric > 50
           or (e ->> 'quantity')::numeric <> floor((e ->> 'quantity')::numeric))
$$;

create table public.shim_logs (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  machine_id      uuid not null,
  tool_id         uuid,
  setup_id        uuid,
  work_order_id   uuid,
  part_id         uuid,
  location        public.shim_location not null,
  unit            public.length_unit not null default 'in',
  items           jsonb not null check (app.shim_items_valid(items)),
  total_thickness numeric(10,4) generated always as (app.shim_stack_total(items)) stored,
  reason          text,
  notes           text,
  recorded_by     uuid not null default auth.uid() references public.profiles (id),
  recorded_at     timestamptz not null default now(),
  idempotency_key text,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, id),
  unique (organization_id, idempotency_key),
  foreign key (organization_id, machine_id) references public.machines (organization_id, id),
  foreign key (organization_id, tool_id) references public.tools (organization_id, id),
  foreign key (organization_id, setup_id) references public.setups (organization_id, id),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, part_id) references public.parts (organization_id, id)
);
create index shim_logs_lookup_idx on public.shim_logs (organization_id, tool_id, part_id, recorded_at desc) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- Inspection
-- ---------------------------------------------------------------------------
-- Plans are keyed by part number so they carry over to every work order.
create table public.inspection_characteristics (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  part_number     text not null,
  balloon         text,
  name            text not null check (char_length(name) between 1 and 80),
  nominal         numeric(12,5) not null,
  lower_tol       numeric(12,5) not null,  -- signed offset, e.g. -0.001
  upper_tol       numeric(12,5) not null,  -- signed offset, e.g. +0.002
  unit            public.length_unit not null default 'in',
  instrument      text not null default 'caliper',
  is_first_run    boolean not null default true,
  is_tight_tolerance boolean not null default false,
  check_every_n   int check (check_every_n > 0),
  sort_order      int not null default 0,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  created_by      uuid default auth.uid(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, id),
  check (upper_tol > lower_tol),
  check (is_first_run or is_tight_tolerance)
);
create index inspection_characteristics_pn_idx on public.inspection_characteristics (organization_id, part_number, sort_order);

create table public.inspection_records (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  type            public.inspection_type not null,
  work_order_id   uuid not null,
  part_id         uuid not null,
  machine_id      uuid,
  setup_id        uuid,
  tool_id         uuid,
  piece_number    int not null default 1 check (piece_number >= 1),
  inspected_by    uuid not null default auth.uid() references public.profiles (id),
  inspected_at    timestamptz not null default now(),
  result          public.inspection_result not null default 'pass',
  notes           text,
  approved_by     uuid,
  approved_at     timestamptz,
  idempotency_key text,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, id),
  unique (organization_id, idempotency_key),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, part_id) references public.parts (organization_id, id),
  foreign key (organization_id, machine_id) references public.machines (organization_id, id),
  foreign key (organization_id, setup_id) references public.setups (organization_id, id),
  foreign key (organization_id, tool_id) references public.tools (organization_id, id)
);
create index inspection_records_setup_idx on public.inspection_records (organization_id, setup_id, type) where deleted_at is null;
create index inspection_records_part_idx on public.inspection_records (organization_id, part_id, inspected_at desc) where deleted_at is null;

create table public.inspection_measurements (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  record_id       uuid not null,
  characteristic_id uuid not null,
  measured        numeric(12,5) not null,
  instrument      text,
  -- Snapshot of the spec at inspection time (plans may change later).
  nominal         numeric(12,5),
  lower_limit     numeric(12,5),
  upper_limit     numeric(12,5),
  deviation       numeric(12,5),
  result          public.inspection_result,
  note            text,
  acknowledged_by uuid,
  acknowledged_at timestamptz,
  unique (record_id, characteristic_id),
  unique (organization_id, id),
  foreign key (organization_id, record_id) references public.inspection_records (organization_id, id) on delete cascade,
  foreign key (organization_id, characteristic_id) references public.inspection_characteristics (organization_id, id),
  check (result <> 'fail' or char_length(coalesce(trim(note), '')) >= 3)
);

-- Pass / warn / fail, decided in the database.
-- fail: outside [nominal+lower_tol, nominal+upper_tol]
-- warn: inside, but within warn_fraction x band width of either limit
create or replace function app.tolerance_result(measured numeric, lower_limit numeric, upper_limit numeric, warn_fraction numeric)
returns public.inspection_result
language sql
immutable
set search_path = ''
as $$
  select case
    when measured < lower_limit or measured > upper_limit then 'fail'
    when least(measured - lower_limit, upper_limit - measured) <= (upper_limit - lower_limit) * warn_fraction then 'warn'
    else 'pass'
  end::public.inspection_result
$$;

create or replace function app.measurement_compute()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.inspection_characteristics;
  v_warn numeric;
begin
  if tg_op = 'UPDATE' and new.measured = old.measured and new.characteristic_id = old.characteristic_id then
    return new;
  end if;
  select * into c from public.inspection_characteristics
   where organization_id = new.organization_id and id = new.characteristic_id;
  select inspection_warn_fraction into v_warn from public.org_settings where organization_id = new.organization_id;
  new.nominal := c.nominal;
  new.lower_limit := c.nominal + c.lower_tol;
  new.upper_limit := c.nominal + c.upper_tol;
  new.deviation := new.measured - c.nominal;
  new.instrument := coalesce(new.instrument, c.instrument);
  new.result := app.tolerance_result(new.measured, new.lower_limit, new.upper_limit, coalesce(v_warn, 0.1));
  if tg_op = 'UPDATE' then
    new.acknowledged_by := null; new.acknowledged_at := null;
  end if;
  return new;
end;
$$;

create trigger inspection_measurements_compute before insert or update on public.inspection_measurements
  for each row execute function app.measurement_compute();

-- Roll the worst measurement up onto the record.
create or replace function app.inspection_rollup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_record uuid := coalesce(new.record_id, old.record_id);
begin
  update public.inspection_records r
     set result = coalesce((
       select case when bool_or(m.result = 'fail') then 'fail'
                   when bool_or(m.result = 'warn') then 'warn' else 'pass' end::public.inspection_result
         from public.inspection_measurements m where m.record_id = v_record), 'pass')
   where r.id = v_record;
  return null;
end;
$$;
create trigger inspection_measurements_rollup after insert or update or delete on public.inspection_measurements
  for each row execute function app.inspection_rollup();

create trigger insert_changes_touch before update on public.insert_changes for each row execute function app.touch_updated_at();
create trigger insert_changes_audit after update or delete on public.insert_changes for each row execute function app.audit_row();
create trigger tools_touch before update on public.tools for each row execute function app.touch_updated_at();
create trigger shim_logs_touch before update on public.shim_logs for each row execute function app.touch_updated_at();
create trigger shim_logs_audit after update or delete on public.shim_logs for each row execute function app.audit_row();
create trigger inspection_characteristics_touch before update on public.inspection_characteristics for each row execute function app.touch_updated_at();
create trigger inspection_characteristics_audit after update or delete on public.inspection_characteristics for each row execute function app.audit_row();
create trigger inspection_records_touch before update on public.inspection_records for each row execute function app.touch_updated_at();
create trigger inspection_records_audit after update or delete on public.inspection_records for each row execute function app.audit_row();
create trigger inspection_measurements_audit after update or delete on public.inspection_measurements for each row execute function app.audit_row();

-- Atomic record + measurements. Runs as the caller (RLS applies).
-- p_measurements: [{"characteristic_id": "...", "measured": 1.2345, "instrument": "micrometer", "note": "..."}]
create or replace function public.record_inspection(
  p_org uuid, p_type public.inspection_type, p_work_order uuid, p_part uuid, p_machine uuid, p_setup uuid,
  p_tool uuid, p_piece_number int, p_notes text, p_measurements jsonb, p_idempotency_key text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.inspection_records where organization_id = p_org and idempotency_key = p_idempotency_key;
  if v_id is not null then return v_id; end if;
  if jsonb_typeof(p_measurements) <> 'array' or jsonb_array_length(p_measurements) = 0 then
    raise exception 'Enter at least one measurement' using errcode = '23514';
  end if;
  insert into public.inspection_records (organization_id, type, work_order_id, part_id, machine_id, setup_id, tool_id,
                                         piece_number, notes, idempotency_key)
  values (p_org, p_type, p_work_order, p_part, p_machine, p_setup, p_tool, coalesce(p_piece_number, 1), p_notes, p_idempotency_key)
  returning id into v_id;
  insert into public.inspection_measurements (organization_id, record_id, characteristic_id, measured, instrument, note)
  select p_org, v_id, (m ->> 'characteristic_id')::uuid, (m ->> 'measured')::numeric, nullif(m ->> 'instrument', ''), nullif(m ->> 'note', '')
    from jsonb_array_elements(p_measurements) m;
  return v_id;
end;
$$;
revoke all on function public.record_inspection(uuid, public.inspection_type, uuid, uuid, uuid, uuid, uuid, int, text, jsonb, text) from public, anon;
grant execute on function public.record_inspection(uuid, public.inspection_type, uuid, uuid, uuid, uuid, uuid, int, text, jsonb, text) to authenticated;

create or replace function public.acknowledge_measurement(p_measurement uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.inspection_measurements;
begin
  select * into m from public.inspection_measurements where id = p_measurement for update;
  if m.id is null or not app.has_min_role(m.organization_id, 'supervisor') or not app.in_department(m.organization_id, 'turning') then
    raise exception 'Only a supervisor can acknowledge out-of-tolerance results' using errcode = '42501';
  end if;
  update public.inspection_measurements set acknowledged_by = auth.uid(), acknowledged_at = now() where id = p_measurement;
end;
$$;

create or replace function public.approve_first_run(p_record uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.inspection_records;
begin
  select * into r from public.inspection_records where id = p_record for update;
  if r.id is null or not app.has_min_role(r.organization_id, 'supervisor') or not app.in_department(r.organization_id, 'turning') then
    raise exception 'Only a supervisor can approve a first run' using errcode = '42501';
  end if;
  if r.type <> 'first_run' then
    raise exception 'Only first-run inspections need approval' using errcode = '23514';
  end if;
  if exists (select 1 from public.inspection_measurements m where m.record_id = r.id and m.result = 'fail' and m.acknowledged_at is null) then
    raise exception 'Acknowledge every out-of-tolerance value before approving' using errcode = '23514';
  end if;
  update public.inspection_records set approved_by = auth.uid(), approved_at = now() where id = p_record;
end;
$$;
revoke all on function public.acknowledge_measurement(uuid) from public, anon;
revoke all on function public.approve_first_run(uuid) from public, anon;
grant execute on function public.acknowledge_measurement(uuid) to authenticated;
grant execute on function public.approve_first_run(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.tools                      enable row level security;
alter table public.insert_changes             enable row level security;
alter table public.setups                     enable row level security;
alter table public.setup_photos               enable row level security;
alter table public.shim_logs                  enable row level security;
alter table public.inspection_characteristics enable row level security;
alter table public.inspection_records         enable row level security;
alter table public.inspection_measurements    enable row level security;

create policy tools_select on public.tools for select to authenticated using (app.is_member(organization_id));
create policy tools_write on public.tools for all to authenticated
  using (app.has_min_role(organization_id, 'admin')) with check (app.has_min_role(organization_id, 'admin'));

create policy insert_changes_select on public.insert_changes for select to authenticated using (app.is_member(organization_id));
create policy insert_changes_insert on public.insert_changes for insert to authenticated
  with check (app.in_department(organization_id, 'turning') and changed_by = auth.uid());
create policy insert_changes_update on public.insert_changes for update to authenticated
  using (app.can_edit_log(organization_id, 'turning', changed_by))
  with check (app.can_edit_log(organization_id, 'turning', changed_by));

create policy setups_select on public.setups for select to authenticated using (app.is_member(organization_id));
create policy setups_insert on public.setups for insert to authenticated
  with check (app.in_department(organization_id, 'turning') and set_up_by = auth.uid());
create policy setups_update on public.setups for update to authenticated
  using (app.can_edit_log(organization_id, 'turning', set_up_by))
  with check (app.can_edit_log(organization_id, 'turning', set_up_by));

create policy setup_photos_select on public.setup_photos for select to authenticated using (app.is_member(organization_id));
create policy setup_photos_insert on public.setup_photos for insert to authenticated
  with check (app.in_department(organization_id, 'turning') and uploaded_by = auth.uid()
              and exists (select 1 from public.setups s where s.id = setup_id and s.organization_id = setup_photos.organization_id and s.status = 'draft'));
create policy setup_photos_delete on public.setup_photos for delete to authenticated
  using (app.can_edit_log(organization_id, 'turning', uploaded_by)
         and exists (select 1 from public.setups s where s.id = setup_id and s.status = 'draft'));

create policy shim_logs_select on public.shim_logs for select to authenticated using (app.is_member(organization_id));
create policy shim_logs_insert on public.shim_logs for insert to authenticated
  with check (app.in_department(organization_id, 'turning') and recorded_by = auth.uid());
create policy shim_logs_update on public.shim_logs for update to authenticated
  using (app.can_edit_log(organization_id, 'turning', recorded_by))
  with check (app.can_edit_log(organization_id, 'turning', recorded_by));

create policy inspection_characteristics_select on public.inspection_characteristics for select to authenticated
  using (app.is_member(organization_id));
create policy inspection_characteristics_write on public.inspection_characteristics for all to authenticated
  using (app.has_min_role(organization_id, 'supervisor')) with check (app.has_min_role(organization_id, 'supervisor'));

create policy inspection_records_select on public.inspection_records for select to authenticated using (app.is_member(organization_id));
create policy inspection_records_insert on public.inspection_records for insert to authenticated
  with check (app.in_department(organization_id, 'turning') and inspected_by = auth.uid()
              and approved_by is null and approved_at is null);
create policy inspection_records_update on public.inspection_records for update to authenticated
  using (app.can_edit_log(organization_id, 'turning', inspected_by))
  with check (app.can_edit_log(organization_id, 'turning', inspected_by));

create policy inspection_measurements_select on public.inspection_measurements for select to authenticated
  using (app.is_member(organization_id));
create policy inspection_measurements_insert on public.inspection_measurements for insert to authenticated
  with check (acknowledged_by is null and exists (
    select 1 from public.inspection_records r where r.id = record_id and r.organization_id = inspection_measurements.organization_id
      and app.can_edit_log(r.organization_id, 'turning', r.inspected_by)));
create policy inspection_measurements_update on public.inspection_measurements for update to authenticated
  using (exists (select 1 from public.inspection_records r where r.id = record_id
      and app.can_edit_log(r.organization_id, 'turning', r.inspected_by)))
  with check (exists (select 1 from public.inspection_records r where r.id = record_id and r.organization_id = inspection_measurements.organization_id
      and app.can_edit_log(r.organization_id, 'turning', r.inspected_by)));

-- Approval / acknowledgement / result fields can only change through the
-- supervisor RPCs or the rollup trigger, never by a plain UPDATE.
create or replace function app.inspection_record_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if pg_trigger_depth() > 1 then
    return new; -- rollup from measurement trigger
  end if;
  new.result := old.result;
  new.inspected_by := old.inspected_by;
  new.inspected_at := old.inspected_at;
  new.type := old.type;
  if (new.approved_by is distinct from old.approved_by or new.approved_at is distinct from old.approved_at)
     and auth.uid() is not null
     and not app.has_min_role(new.organization_id, 'supervisor') then
    raise exception 'Only a supervisor can approve a first run' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger inspection_records_guard before update on public.inspection_records
  for each row execute function app.inspection_record_guard();

create or replace function app.inspection_measurement_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.acknowledged_by is distinct from old.acknowledged_by or new.acknowledged_at is distinct from old.acknowledged_at)
     and new.acknowledged_by is not null
     and auth.uid() is not null
     and not app.has_min_role(new.organization_id, 'supervisor') then
    raise exception 'Only a supervisor can acknowledge out-of-tolerance results' using errcode = '42501';
  end if;
  return new;
end;
$$;
-- Named so it sorts before "inspection_measurements_compute" (triggers fire alphabetically).
create trigger inspection_measurements_aa_guard before update on public.inspection_measurements
  for each row execute function app.inspection_measurement_guard();

create or replace function app.insert_change_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.changed_by := auth.uid(); end if;
    if new.changed_at > now() then new.changed_at := now(); end if;
  else
    new.changed_by := old.changed_by;
  end if;
  return new;
end;
$$;
create trigger insert_changes_guard before insert or update on public.insert_changes
  for each row execute function app.insert_change_guard();
