-- =============================================================================
-- Traveler: QR scan-event tracking of a work order through the shop.
--   * Work-order route flags: requires_saw (false = material arrives pre-cut),
--     requires_milling.
--   * Per-company settings (module is OFF by default).
--   * One traveler per work order (short id for the QR). The QR token is an
--     HMAC of the short id and a version number with a per-company secret, so
--     nothing guessable is stored and bumping the version revokes old prints.
--   * traveler_events: append-only scan log. Inserts only through
--     public.traveler_scan (server time, permissions, route rules, idempotent).
-- Everything here only ADDS objects/columns; existing data is untouched.
-- The route rules mirror features/traveler/route.ts (tests compare the two).
-- =============================================================================

-- ------------------------------------------------------------------ flags
alter table public.work_orders
  add column requires_saw boolean not null default true,
  add column requires_milling boolean not null default false;

alter table public.org_settings
  add column traveler_enabled boolean not null default false,
  add column traveler_stuck_hours int not null default 24 check (traveler_stuck_hours between 1 and 720),
  add column traveler_qr_size_in numeric(3,2) not null default 1.50 check (traveler_qr_size_in between 1.00 and 4.00),
  add column traveler_require_heat_lot boolean not null default false,
  add column traveler_require_carrier boolean not null default false,
  add column traveler_require_clock_in boolean not null default false;

alter table public.org_secrets
  add column traveler_secret text not null default encode(extensions.gen_random_bytes(32), 'hex');

-- "Shipping & receiving" is a permission group (no log module of its own).
create or replace function app.init_organization(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.org_settings (organization_id) values (p_org) on conflict do nothing;
  insert into public.org_secrets (organization_id) values (p_org) on conflict do nothing;
  insert into public.departments (organization_id, key, name, sort_order) values
    (p_org, 'saw', 'Saw', 10),
    (p_org, 'turning', 'Turning', 20),
    (p_org, 'milling', 'Milling', 30),
    (p_org, 'maintenance', 'Maintenance', 40),
    (p_org, 'shipping', 'Shipping & receiving', 50)
  on conflict do nothing;
end;
$$;

insert into public.departments (organization_id, key, name, sort_order)
  select id, 'shipping', 'Shipping & receiving', 50 from public.organizations
on conflict do nothing;

-- ------------------------------------------------------------------ types
create type public.traveler_step as enum (
  'material_received', 'released_to_saw', 'cut_complete', 'ready_at_workstation',
  'received_at_milling', 'received_for_shipping', 'shipped');
create type public.traveler_event_kind as enum ('confirm', 'close_step', 'override', 'reverse');
create type public.traveler_source as enum ('traveler_qr', 'station_qr', 'manual');

-- ------------------------------------------------------------------ travelers
create table public.travelers (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  work_order_id    uuid not null,
  short_id         text not null unique check (short_id ~ '^[23456789abcdefghjkmnpqrstuvwxyz]{8}$'),
  token_version    int not null default 1 check (token_version > 0),
  token_rotated_at timestamptz,
  created_at       timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, work_order_id),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id) on delete cascade
);

alter table public.travelers enable row level security;
create policy travelers_select on public.travelers for select to authenticated using (app.is_member(organization_id));
revoke insert, update, delete on public.travelers from authenticated, anon;

-- 8 characters, no look-alikes (0/o, 1/l/i).
create or replace function app.new_short_id()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := '23456789abcdefghjkmnpqrstuvwxyz';
  b bytea;
  s text;
begin
  loop
    b := extensions.gen_random_bytes(8);
    s := '';
    for i in 0..7 loop
      s := s || substr(alphabet, (get_byte(b, i) % length(alphabet)) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.travelers where short_id = s);
  end loop;
  return s;
end;
$$;

create or replace function app.create_traveler()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.travelers (organization_id, work_order_id, short_id)
  values (new.organization_id, new.id, app.new_short_id())
  on conflict (organization_id, work_order_id) do nothing;
  return new;
end;
$$;
create trigger work_orders_traveler after insert on public.work_orders for each row execute function app.create_traveler();

insert into public.travelers (organization_id, work_order_id, short_id)
  select organization_id, id, app.new_short_id() from public.work_orders
on conflict do nothing;

-- Token = first 22 chars of base64url(HMAC-SHA256(short_id:version, company secret)) ≈ 128 bits.
create or replace function app.traveler_token(p_org uuid, p_short_id text, p_version int)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select substr(translate(encode(extensions.hmac(p_short_id || ':' || p_version, s.traveler_secret, 'sha256'), 'base64'), '+/=', '-_'), 1, 22)
  from public.org_secrets s where s.organization_id = p_org
$$;
revoke all on function app.traveler_token(uuid, text, int) from public, anon, authenticated;

-- ------------------------------------------------------------------ events
create table public.traveler_events (
  id               uuid primary key default gen_random_uuid(),
  seq              bigint generated always as identity,
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  work_order_id    uuid not null,
  step             public.traveler_step not null,
  kind             public.traveler_event_kind not null,
  user_id          uuid not null references public.profiles (id),
  occurred_at      timestamptz not null default now(),
  quantity         int check (quantity between 1 and 1000000),
  scrap_quantity   int check (scrap_quantity between 0 and 1000000),
  machine_id       uuid,
  location         text check (char_length(location) <= 80),
  material_text    text check (char_length(material_text) <= 200),
  heat_lot         text check (char_length(heat_lot) <= 80),
  supplier         text check (char_length(supplier) <= 120),
  condition        text check (char_length(condition) <= 200),
  carrier          text check (char_length(carrier) <= 80),
  tracking_number  text check (char_length(tracking_number) <= 120),
  ship_date        date,
  comment          text check (char_length(comment) <= 1000),
  exception_reason text check (char_length(exception_reason) <= 1000),
  client_event_id  text not null check (char_length(client_event_id) between 8 and 80),
  source           public.traveler_source not null default 'manual',
  station          text check (char_length(station) <= 40), -- for station QR codes later
  unique (organization_id, id),
  unique (organization_id, client_event_id),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id) on delete cascade,
  foreign key (organization_id, machine_id) references public.machines (organization_id, id),
  check (kind = 'confirm' or char_length(trim(coalesce(exception_reason, ''))) >= 3)
);
create index traveler_events_wo_idx on public.traveler_events (organization_id, work_order_id, seq);
create index traveler_events_exc_idx on public.traveler_events (organization_id, occurred_at desc) where kind <> 'confirm';

alter table public.traveler_events enable row level security;
create policy traveler_events_select on public.traveler_events for select to authenticated using (app.is_member(organization_id));
-- No insert/update/delete policies: writes only through public.traveler_scan.
revoke insert, update, delete, truncate on public.traveler_events from authenticated, anon;

-- Append-only, even for privileged paths. Rows may only disappear when their
-- work order or company is deleted (a cascade, which runs inside a trigger).
create or replace function app.traveler_events_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'Traveler events are append-only. Record a correction as a new event.' using errcode = '42501';
end;
$$;
create trigger traveler_events_no_change before update or delete on public.traveler_events
  for each row execute function app.traveler_events_append_only();
create trigger traveler_events_no_truncate before truncate on public.traveler_events
  for each statement execute function app.traveler_events_append_only();

-- ------------------------------------------------------------------ route rules
create or replace function app.traveler_route(p_requires_saw boolean, p_requires_milling boolean)
returns public.traveler_step[]
language sql
immutable
set search_path = ''
as $$
  select array_agg(s order by s)
  from unnest(enum_range(null::public.traveler_step)) s
  where (p_requires_saw or s not in ('released_to_saw', 'cut_complete'))
    and (p_requires_milling or s <> 'received_at_milling')
$$;

create or replace function app.traveler_counting(p_step public.traveler_step, p_requires_saw boolean)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_step = 'cut_complete' then 'cut'
    when p_step = 'released_to_saw' then 'binary'
    when p_step = 'material_received' then case when p_requires_saw then 'binary' else 'pieces' end
    else 'pieces'
  end
$$;

-- State of every step on the route, derived from the event log (and Saw logs
-- for cutting). Mirrors deriveState() in features/traveler/route.ts.
create or replace function app.traveler_state(p_work_order uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  wo public.work_orders;
  v_saw int;
  v_route public.traveler_step[];
  s public.traveler_step;
  v_count text;
  v_total int;
  v_last_rev bigint;
  v_last_close bigint;
  v_any_after boolean;
  v_closed boolean;
  v_done boolean;
  v_open boolean;
  v_cap int;
  prev jsonb := null;
  out jsonb := '[]'::jsonb;
begin
  select * into wo from public.work_orders where id = p_work_order;
  if wo.id is null then return null; end if;
  select coalesce(sum(pieces), 0)::int into v_saw from public.production_logs
   where organization_id = wo.organization_id and work_order_id = wo.id and department = 'saw' and deleted_at is null;
  v_route := app.traveler_route(wo.requires_saw, wo.requires_milling);

  foreach s in array v_route loop
    v_count := app.traveler_counting(s, wo.requires_saw);
    select coalesce(max(seq) filter (where kind = 'reverse'), 0),
           coalesce(max(seq) filter (where kind = 'close_step'), 0)
      into v_last_rev, v_last_close
      from public.traveler_events where work_order_id = wo.id and step = s;
    select exists (select 1 from public.traveler_events
                    where work_order_id = wo.id and step = s and kind <> 'reverse' and seq > v_last_rev)
      into v_any_after;

    if v_count = 'pieces' then
      select coalesce(sum(case when kind in ('confirm', 'override') then coalesce(quantity, 0)
                               when kind = 'reverse' then -coalesce(quantity, 0) else 0 end), 0)::int
        into v_total from public.traveler_events where work_order_id = wo.id and step = s;
    elsif v_count = 'cut' then
      v_total := v_saw;
    else
      v_total := 0;
    end if;
    v_total := greatest(v_total, 0);

    v_closed := v_last_close > 0 and v_last_close > v_last_rev;
    v_done := case when v_count = 'pieces' then v_total >= wo.quantity_ordered or v_closed else v_any_after end;
    v_open := case when prev is null then true
                   when prev ->> 'counting' = 'binary' then (prev ->> 'done')::boolean
                   else (prev ->> 'total')::int > 0 or (prev ->> 'done')::boolean end;
    v_cap := case when v_count <> 'pieces' or prev is null then null
                  when prev ->> 'counting' = 'binary' then wo.quantity_ordered
                  else (prev ->> 'total')::int end;

    prev := jsonb_build_object('step', s, 'counting', v_count, 'total', v_total, 'cap', v_cap, 'open', v_open, 'done', v_done,
                               'closedShort', v_count = 'pieces' and v_closed and v_total < wo.quantity_ordered);
    out := out || jsonb_build_array(prev);
  end loop;
  return out;
end;
$$;
revoke all on function app.traveler_state(uuid) from public, anon;

-- Readable state for members (the app shows progress from this).
create or replace function public.traveler_state(p_work_order uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.work_orders where id = p_work_order;
  if v_org is null or not app.is_member(v_org) then return null; end if;
  return app.traveler_state(p_work_order);
end;
$$;
revoke all on function public.traveler_state(uuid) from public, anon;
grant execute on function public.traveler_state(uuid) to authenticated;

-- ------------------------------------------------------------------ open a scanned QR
-- Returns the work order behind a short id, for members of its company only,
-- and whether the printed token is the current one. A scan never grants access.
create or replace function public.traveler_open(p_short_id text, p_token text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t public.travelers;
  v_status text;
begin
  select * into t from public.travelers where short_id = lower(trim(p_short_id));
  if t.id is null or not app.is_member(t.organization_id) then return null; end if;
  v_status := case
    when p_token is null or p_token = '' then 'none'
    when p_token = app.traveler_token(t.organization_id, t.short_id, t.token_version) then 'valid'
    when exists (select 1 from generate_series(1, t.token_version - 1) v
                  where p_token = app.traveler_token(t.organization_id, t.short_id, v)) then 'replaced'
    else 'invalid'
  end;
  return jsonb_build_object('work_order_id', t.work_order_id, 'organization_id', t.organization_id, 'short_id', t.short_id, 'token_status', v_status);
end;
$$;
revoke all on function public.traveler_open(text, text) from public, anon;
grant execute on function public.traveler_open(text, text) to authenticated;

-- The QR link for printing (supervisor and up). Rotating makes old prints show "replaced".
create or replace function public.traveler_print_link(p_work_order uuid, p_rotate boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.travelers;
begin
  select * into t from public.travelers where work_order_id = p_work_order for update;
  if t.id is null or not app.has_min_role(t.organization_id, 'supervisor') then
    raise exception 'Only a supervisor can print travelers' using errcode = '42501';
  end if;
  if p_rotate then
    update public.travelers set token_version = token_version + 1, token_rotated_at = now() where id = t.id returning * into t;
    insert into public.audit_log (organization_id, table_name, row_id, action, actor_id, reason, old_data, new_data)
    values (t.organization_id, 'travelers', t.id, 'UPDATE', auth.uid(), 'Traveler QR replaced (old printouts no longer valid)',
            jsonb_build_object('token_version', t.token_version - 1), jsonb_build_object('token_version', t.token_version));
  end if;
  return jsonb_build_object('short_id', t.short_id, 'token', app.traveler_token(t.organization_id, t.short_id, t.token_version), 'version', t.token_version);
end;
$$;
revoke all on function public.traveler_print_link(uuid, boolean) from public, anon;
grant execute on function public.traveler_print_link(uuid, boolean) to authenticated;

-- ------------------------------------------------------------------ scan
-- p: { work_order_id, step, kind, quantity, scrap_quantity, machine_id, location,
--      material_text, heat_lot, supplier, condition, carrier, tracking_number,
--      ship_date, comment, reason, client_event_id, source, station }
-- Returns { id, duplicate }. Server decides who and when.
create or replace function public.traveler_scan(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := nullif(trim(p ->> 'client_event_id'), '');
  v_step public.traveler_step;
  v_kind public.traveler_event_kind;
  v_qty int := nullif(p ->> 'quantity', '')::int;
  v_reason text := nullif(trim(coalesce(p ->> 'reason', '')), '');
  v_existing uuid;
  wo public.work_orders;
  st public.org_settings;
  v_role public.app_role;
  v_state jsonb;
  s jsonb;
  prev jsonb;
  v_idx int;
  v_machine uuid := nullif(p ->> 'machine_id', '')::uuid;
  v_id uuid;
  v_depts text[];
begin
  if v_key is null then raise exception 'Missing client_event_id' using errcode = '22023'; end if;

  select * into wo from public.work_orders where id = nullif(p ->> 'work_order_id', '')::uuid for update;
  if wo.id is null or not app.is_member(wo.organization_id) then
    raise exception 'Work order not found' using errcode = '42501';
  end if;

  -- Retry-safe: the same client_event_id returns the event already saved.
  select id into v_existing from public.traveler_events where organization_id = wo.organization_id and client_event_id = v_key;
  if v_existing is not null then
    return jsonb_build_object('id', v_existing, 'duplicate', true);
  end if;

  select * into st from public.org_settings where organization_id = wo.organization_id;
  if not st.traveler_enabled then
    raise exception 'The traveler isn''t turned on for this shop' using errcode = '42501';
  end if;
  if wo.status in ('completed', 'cancelled') and coalesce(p ->> 'kind', 'confirm') = 'confirm' then
    raise exception 'This work order is %', replace(wo.status::text, '_', ' ') using errcode = '23514';
  end if;

  begin
    v_step := (p ->> 'step')::public.traveler_step;
    v_kind := coalesce(nullif(p ->> 'kind', ''), 'confirm')::public.traveler_event_kind;
  exception when invalid_text_representation then
    raise exception 'Unknown step' using errcode = '22023';
  end;

  v_role := app.current_role_in(wo.organization_id);

  if st.traveler_require_clock_in and not exists (
    select 1 from public.time_entries where organization_id = wo.organization_id and user_id = auth.uid() and clock_out_at is null) then
    raise exception 'Clock in before scanning' using errcode = '42501';
  end if;

  v_state := app.traveler_state(wo.id);
  select e, i into s, v_idx from jsonb_array_elements(v_state) with ordinality as x(e, i) where e ->> 'step' = v_step::text;
  if s is null then
    raise exception '%', case when v_step = 'received_at_milling' then 'This work order doesn''t go to milling.'
                              else 'This work order skips that step (the material came pre-cut).' end
      using errcode = '23514';
  end if;
  if v_idx > 1 then prev := v_state -> (v_idx::int - 2); end if;

  -- Permissions.
  if v_kind <> 'confirm' then
    if not app.has_min_role(wo.organization_id, 'supervisor') then
      raise exception 'Only a supervisor can do that.' using errcode = '42501';
    end if;
    if v_reason is null or char_length(v_reason) < 3 then
      raise exception 'Write the reason.' using errcode = '23514';
    end if;
  else
    v_depts := case v_step
      when 'material_received' then array['shipping']
      when 'released_to_saw' then array['saw']
      when 'cut_complete' then array['saw']
      when 'ready_at_workstation' then array['saw', 'turning', 'milling']
      when 'received_at_milling' then array['milling']
      else array['shipping'] end;
    if not app.has_min_role(wo.organization_id, 'supervisor')
       and not exists (select 1 from unnest(v_depts) d where app.in_department(wo.organization_id, d)) then
      raise exception 'This step is confirmed by %.', case v_step
          when 'material_received' then 'Shipping & receiving' when 'released_to_saw' then 'the Saw'
          when 'cut_complete' then 'the Saw' when 'ready_at_workstation' then 'Saw, Turning or Milling'
          when 'received_at_milling' then 'Milling' else 'Shipping & receiving' end
        using errcode = '42501';
    end if;
  end if;

  -- Route rules (same as checkScan in route.ts).
  if v_kind = 'close_step' then
    if (s ->> 'done')::boolean then raise exception 'This step is already done.' using errcode = '23514'; end if;
    v_qty := null;
  elsif v_kind = 'reverse' then
    if not (s ->> 'done')::boolean and (s ->> 'total')::int = 0 then
      raise exception 'Nothing to reverse on this step yet.' using errcode = '23514';
    end if;
    if s ->> 'counting' <> 'pieces' then v_qty := null;
    elsif v_qty is not null and (v_qty < 1 or v_qty > (s ->> 'total')::int) then
      raise exception 'Reverse between 1 and % pieces.', s ->> 'total' using errcode = '23514';
    end if;
  else
    if s ->> 'counting' = 'pieces' then
      if v_qty is null or v_qty < 1 then raise exception 'Enter how many pieces.' using errcode = '23514'; end if;
    else
      v_qty := null;
    end if;
    if v_kind = 'confirm' then
      if not (s ->> 'open')::boolean then
        raise exception 'Waiting for the previous step first.' using errcode = '23514';
      end if;
      if (s ->> 'done')::boolean then raise exception 'This step is already done.' using errcode = '23514'; end if;
      if s ->> 'counting' = 'pieces' and s ->> 'cap' is not null and (s ->> 'total')::int + v_qty > (s ->> 'cap')::int then
        raise exception 'Only % more piece(s) can be confirmed here.', greatest((s ->> 'cap')::int - (s ->> 'total')::int, 0) using errcode = '23514';
      end if;
      if s ->> 'counting' = 'cut' and (s ->> 'total')::int < wo.quantity_ordered then
        raise exception 'Only % of % cut. Log the rest on the Saw, or ask a supervisor to close it short.', s ->> 'total', wo.quantity_ordered using errcode = '23514';
      end if;
    end if;
    -- Required fields per step and settings.
    if v_step = 'material_received' and wo.requires_saw and nullif(trim(coalesce(p ->> 'material_text', '')), '') is null then
      raise exception 'Describe the material received (e.g. 12 bars × 12 ft).' using errcode = '23514';
    end if;
    if v_step = 'material_received' and st.traveler_require_heat_lot and nullif(trim(coalesce(p ->> 'heat_lot', '')), '') is null then
      raise exception 'Enter the heat / lot number.' using errcode = '23514';
    end if;
    if v_step = 'ready_at_workstation' and v_machine is null and nullif(trim(coalesce(p ->> 'location', '')), '') is null then
      raise exception 'Choose the machine or workstation.' using errcode = '23514';
    end if;
    if v_step = 'shipped' and st.traveler_require_carrier
       and (nullif(trim(coalesce(p ->> 'carrier', '')), '') is null or nullif(trim(coalesce(p ->> 'tracking_number', '')), '') is null) then
      raise exception 'Enter the carrier and tracking number.' using errcode = '23514';
    end if;
  end if;

  insert into public.traveler_events (
    organization_id, work_order_id, step, kind, user_id, occurred_at, quantity, scrap_quantity, machine_id, location,
    material_text, heat_lot, supplier, condition, carrier, tracking_number, ship_date, comment, exception_reason,
    client_event_id, source, station)
  values (
    wo.organization_id, wo.id, v_step, v_kind, auth.uid(), now(), v_qty,
    case when v_step = 'cut_complete' then nullif(p ->> 'scrap_quantity', '')::int end,
    case when v_step = 'ready_at_workstation' then v_machine end,
    case when v_step = 'ready_at_workstation' then nullif(trim(coalesce(p ->> 'location', '')), '') end,
    case when v_step = 'material_received' then nullif(trim(coalesce(p ->> 'material_text', '')), '') end,
    case when v_step = 'material_received' then nullif(trim(coalesce(p ->> 'heat_lot', '')), '') end,
    case when v_step = 'material_received' then nullif(trim(coalesce(p ->> 'supplier', '')), '') end,
    case when v_step in ('material_received', 'received_for_shipping') then nullif(trim(coalesce(p ->> 'condition', '')), '') end,
    case when v_step = 'shipped' then nullif(trim(coalesce(p ->> 'carrier', '')), '') end,
    case when v_step = 'shipped' then nullif(trim(coalesce(p ->> 'tracking_number', '')), '') end,
    case when v_step = 'shipped' then coalesce(nullif(p ->> 'ship_date', '')::date, app.org_today(wo.organization_id)) end,
    nullif(trim(coalesce(p ->> 'comment', '')), ''),
    case when v_kind <> 'confirm' then v_reason end,
    v_key,
    coalesce(nullif(p ->> 'source', ''), 'manual')::public.traveler_source,
    nullif(trim(coalesce(p ->> 'station', '')), ''))
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'duplicate', false);
exception
  when unique_violation then
    -- Two identical retries raced: return the one that won.
    select id into v_existing from public.traveler_events where organization_id = wo.organization_id and client_event_id = v_key;
    if v_existing is null then raise; end if;
    return jsonb_build_object('id', v_existing, 'duplicate', true);
end;
$$;
revoke all on function public.traveler_scan(jsonb) from public, anon;
grant execute on function public.traveler_scan(jsonb) to authenticated;
