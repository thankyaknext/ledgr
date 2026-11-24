-- =============================================================================
-- Shared production foundation: machines, work orders, parts, production logs.
-- Composite foreign keys (organization_id, id) make cross-tenant references
-- impossible even for rows a user could otherwise insert.
-- =============================================================================

create type public.machine_status as enum ('active', 'down', 'retired');
create type public.work_order_status as enum ('open', 'in_progress', 'on_hold', 'completed', 'cancelled');
create type public.stock_shape as enum ('round', 'square', 'hex', 'flat', 'tube');

create table public.machines (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  department      text not null,
  name            text not null check (char_length(name) between 1 and 80),
  machine_type    text,
  status          public.machine_status not null default 'active',
  notes           text,
  created_at      timestamptz not null default now(),
  created_by      uuid default auth.uid(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, id),
  unique (organization_id, name),
  foreign key (organization_id, department) references public.departments (organization_id, key)
);

create table public.work_orders (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  number          text not null check (char_length(number) between 1 and 40),
  customer        text,
  due_date        date,
  status          public.work_order_status not null default 'open',
  quantity_ordered int not null check (quantity_ordered > 0),
  notes           text,
  created_at      timestamptz not null default now(),
  created_by      uuid default auth.uid(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, id),
  unique (organization_id, number)
);
create index work_orders_search_idx on public.work_orders (organization_id, status, due_date);

create table public.parts (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  work_order_id   uuid not null,
  name            text not null check (char_length(name) between 1 and 120),
  part_number     text not null check (char_length(part_number) between 1 and 60),
  revision        text,
  material        text,
  quantity        int check (quantity > 0), -- null => work order quantity
  created_at      timestamptz not null default now(),
  created_by      uuid default auth.uid(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, id),
  unique (organization_id, work_order_id, part_number),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id) on delete cascade
);
create index parts_number_idx on public.parts (organization_id, part_number);

-- One table for every department's piece counts.
create table public.production_logs (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  department      text not null,
  user_id         uuid not null default auth.uid() references public.profiles (id),
  work_order_id   uuid not null,
  part_id         uuid not null,
  machine_id      uuid,
  setup_id        uuid, -- FK added by turning migration
  pieces          int not null check (pieces between 1 and 100000),
  notes           text,
  logged_at       timestamptz not null default now(),
  idempotency_key text,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, id),
  unique (organization_id, idempotency_key),
  foreign key (organization_id, department) references public.departments (organization_id, key),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, part_id) references public.parts (organization_id, id),
  foreign key (organization_id, machine_id) references public.machines (organization_id, id)
);
create index production_logs_part_idx on public.production_logs (organization_id, part_id, logged_at desc) where deleted_at is null;
create index production_logs_wo_idx on public.production_logs (organization_id, work_order_id) where deleted_at is null;
create index production_logs_user_idx on public.production_logs (organization_id, user_id, logged_at desc);
create index production_logs_machine_idx on public.production_logs (organization_id, machine_id, logged_at) where deleted_at is null;

-- Raw stock dimensions for Cutter logs (1:1 with a production log).
create table public.cut_details (
  log_id          uuid primary key,
  organization_id uuid not null,
  shape           public.stock_shape not null,
  unit            public.length_unit not null default 'in',
  diameter        numeric(10,4) check (diameter > 0),
  across_flats    numeric(10,4) check (across_flats > 0),
  thickness       numeric(10,4) check (thickness > 0),
  width           numeric(10,4) check (width > 0),
  outer_diameter  numeric(10,4) check (outer_diameter > 0),
  wall            numeric(10,4) check (wall > 0),
  length          numeric(10,4) not null check (length > 0),
  material_grade  text,
  heat_lot        text,
  foreign key (organization_id, log_id) references public.production_logs (organization_id, id) on delete cascade,
  check (case shape
    when 'round' then diameter is not null
    when 'square' then across_flats is not null
    when 'hex' then across_flats is not null
    when 'flat' then thickness is not null and width is not null
    when 'tube' then outer_diameter is not null and wall is not null and wall * 2 < outer_diameter
  end)
);

-- The server decides who and when: user_id and logged_at cannot be forged,
-- and identity columns cannot be changed after insert.
create or replace function app.production_log_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.user_id := auth.uid();
    end if;
    -- Users always get the server clock; only service-role jobs (seed, imports) may backdate.
    if auth.uid() is not null or new.logged_at is null then
      new.logged_at := now();
    end if;
    return new;
  end if;
  if new.organization_id <> old.organization_id or new.user_id <> old.user_id
     or new.department <> old.department or new.logged_at <> old.logged_at then
    raise exception 'Owner, department and time of a log cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger production_logs_guard before insert or update on public.production_logs
  for each row execute function app.production_log_guard();
create trigger production_logs_touch before update on public.production_logs
  for each row execute function app.touch_updated_at();
create trigger production_logs_audit after update or delete on public.production_logs
  for each row execute function app.audit_row();
create trigger cut_details_audit after update or delete on public.cut_details
  for each row execute function app.audit_row();

create trigger machines_touch before update on public.machines for each row execute function app.touch_updated_at();
create trigger work_orders_touch before update on public.work_orders for each row execute function app.touch_updated_at();
create trigger parts_touch before update on public.parts for each row execute function app.touch_updated_at();
create trigger work_orders_audit after update or delete on public.work_orders for each row execute function app.audit_row();

-- Running totals (security_invoker => caller's RLS applies).
create view public.part_progress with (security_invoker = true) as
select p.organization_id, p.id as part_id, p.work_order_id,
       coalesce(p.quantity, w.quantity_ordered) as quantity_required,
       coalesce(sum(l.pieces) filter (where l.department = 'cutter'), 0)::int as pieces_cut,
       coalesce(sum(l.pieces) filter (where l.department <> 'cutter'), 0)::int as pieces_machined,
       coalesce(sum(l.pieces), 0)::int as pieces_total
  from public.parts p
  join public.work_orders w on w.organization_id = p.organization_id and w.id = p.work_order_id
  left join public.production_logs l on l.organization_id = p.organization_id and l.part_id = p.id and l.deleted_at is null
 group by p.organization_id, p.id, p.work_order_id, p.quantity, w.quantity_ordered;

create view public.production_by_department with (security_invoker = true) as
select l.organization_id, l.work_order_id, l.part_id, l.department, sum(l.pieces)::int as pieces, max(l.logged_at) as last_logged_at
  from public.production_logs l
 where l.deleted_at is null
 group by l.organization_id, l.work_order_id, l.part_id, l.department;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.machines        enable row level security;
alter table public.work_orders     enable row level security;
alter table public.parts           enable row level security;
alter table public.production_logs enable row level security;
alter table public.cut_details     enable row level security;

create policy machines_select on public.machines for select to authenticated using (app.is_member(organization_id));
create policy machines_write on public.machines for all to authenticated
  using (app.has_min_role(organization_id, 'admin')) with check (app.has_min_role(organization_id, 'admin'));

create policy work_orders_select on public.work_orders for select to authenticated using (app.is_member(organization_id));
create policy work_orders_write on public.work_orders for all to authenticated
  using (app.has_min_role(organization_id, 'supervisor')) with check (app.has_min_role(organization_id, 'supervisor'));

create policy parts_select on public.parts for select to authenticated using (app.is_member(organization_id));
create policy parts_write on public.parts for all to authenticated
  using (app.has_min_role(organization_id, 'supervisor')) with check (app.has_min_role(organization_id, 'supervisor'));

create policy production_logs_select on public.production_logs for select to authenticated
  using (app.is_member(organization_id));
create policy production_logs_insert on public.production_logs for insert to authenticated
  with check (app.is_member(organization_id) and user_id = auth.uid() and app.in_department(organization_id, department));
create policy production_logs_update on public.production_logs for update to authenticated
  using (app.can_edit_log(organization_id, department, user_id))
  with check (app.can_edit_log(organization_id, department, user_id));
-- No hard deletes for logs (soft delete via deleted_at).

create policy cut_details_select on public.cut_details for select to authenticated using (app.is_member(organization_id));
create policy cut_details_insert on public.cut_details for insert to authenticated
  with check (exists (select 1 from public.production_logs l where l.id = log_id and l.organization_id = cut_details.organization_id
                      and app.can_edit_log(l.organization_id, l.department, l.user_id)));
create policy cut_details_update on public.cut_details for update to authenticated
  using (exists (select 1 from public.production_logs l where l.id = log_id
                 and app.can_edit_log(l.organization_id, l.department, l.user_id)))
  with check (exists (select 1 from public.production_logs l where l.id = log_id and l.organization_id = cut_details.organization_id
                 and app.can_edit_log(l.organization_id, l.department, l.user_id)));
