-- =============================================================================
-- Traveler database tests: append-only log, server time, idempotency, route
-- rules, permissions by department/role, tokens, tenant isolation.
-- Runs in a transaction that is rolled back. Any failure raises an exception.
-- Usage: psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/traveler.sql
-- =============================================================================
\set QUIET on
begin;

create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  execute 'set local role authenticated';
end $$;

create or replace function pg_temp.as_superuser() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Run a scan as a user; returns 'ok', 'dup' or the error message.
create or replace function pg_temp.scan(uid uuid, p jsonb) returns text language plpgsql as $$
declare r jsonb;
begin
  perform pg_temp.as_user(uid);
  r := public.traveler_scan(p || jsonb_build_object('client_event_id', coalesce(p ->> 'client_event_id', gen_random_uuid()::text)));
  perform pg_temp.as_superuser();
  return case when (r ->> 'duplicate')::boolean then 'dup' else 'ok' end;
exception when others then
  perform pg_temp.as_superuser();
  return sqlerrm;
end $$;

do $test$
declare
  u_ship uuid := gen_random_uuid();  -- operator, Shipping & receiving
  u_saw  uuid := gen_random_uuid();  -- operator, Saw + Turning
  u_sup  uuid := gen_random_uuid();  -- supervisor (no departments)
  u_b    uuid := gen_random_uuid();  -- admin of company B
  p uuid; oa uuid; ob uuid; w uuid; w_pre uuid; w_mill uuid; wb uuid; m uuid;
  r text; n int; j jsonb; tok text; tok2 text; sid text;
  t0 timestamptz;
  failures text[] := '{}';
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', e, '', now(), '{}', jsonb_build_object('full_name', e), now(), now()
    from (values (u_ship, 'trv-ship@test.invalid'), (u_saw, 'trv-saw@test.invalid'), (u_sup, 'trv-sup@test.invalid'), (u_b, 'trv-b@test.invalid')) v(id, e);

  insert into public.organizations (name, slug) values ('Trv A', 'trv-a-' || substr(md5(random()::text), 1, 6)) returning id into oa;
  insert into public.organizations (name, slug) values ('Trv B', 'trv-b-' || substr(md5(random()::text), 1, 6)) returning id into ob;
  perform app.init_organization(oa);
  perform app.init_organization(ob);
  insert into public.memberships (organization_id, user_id, role) values (oa, u_ship, 'operator'), (oa, u_saw, 'operator'), (oa, u_sup, 'supervisor'), (ob, u_b, 'admin');
  insert into public.membership_departments (organization_id, membership_id, department)
    select organization_id, id, d from public.memberships, unnest(case user_id when u_ship then array['shipping'] else array['saw', 'turning'] end) d
     where user_id in (u_ship, u_saw);

  insert into public.machines (organization_id, department, name) values (oa, 'turning', 'L1') returning id into m;
  insert into public.work_orders (organization_id, number, quantity_ordered) values (oa, 'T-1', 10) returning id into w;
  insert into public.work_orders (organization_id, number, quantity_ordered, requires_saw) values (oa, 'T-PRE', 10, false) returning id into w_pre;
  insert into public.work_orders (organization_id, number, quantity_ordered, requires_milling) values (oa, 'T-MILL', 10, true) returning id into w_mill;
  insert into public.work_orders (organization_id, number, quantity_ordered) values (ob, 'B-1', 10) returning id into wb;

  -- ------------------------------------------------ travelers exist, module off
  select count(*) into n from public.travelers where work_order_id in (w, w_pre, w_mill, wb);
  if n <> 4 then failures := failures || format('expected 4 travelers, got %s', n); end if;

  r := pg_temp.scan(u_ship, jsonb_build_object('work_order_id', w, 'step', 'material_received', 'material_text', '3 bars'));
  if r not like '%isn''t turned on%' then failures := failures || ('module off: ' || r); end if;
  update public.org_settings set traveler_enabled = true where organization_id in (oa, ob);

  -- ------------------------------------------------ route and permissions
  r := pg_temp.scan(u_saw, jsonb_build_object('work_order_id', w, 'step', 'material_received', 'material_text', '3 bars'));
  if r not like '%Shipping & receiving%' then failures := failures || ('saw op received material: ' || r); end if;
  r := pg_temp.scan(u_saw, jsonb_build_object('work_order_id', w, 'step', 'released_to_saw'));
  if r not like '%previous step%' then failures := failures || ('skip ahead allowed: ' || r); end if;
  r := pg_temp.scan(u_ship, jsonb_build_object('work_order_id', w, 'step', 'material_received'));
  if r not like '%Describe the material%' then failures := failures || ('material text not required: ' || r); end if;

  t0 := clock_timestamp();
  r := pg_temp.scan(u_ship, jsonb_build_object('work_order_id', w, 'step', 'material_received', 'material_text', '3 bars x 12 ft',
                                               'client_event_id', 'evt-retry-1', 'occurred_at', '2001-01-01T00:00:00Z', 'user_id', u_sup));
  if r <> 'ok' then failures := failures || ('receive: ' || r); end if;
  -- Retry with the same id: one event.
  r := pg_temp.scan(u_ship, jsonb_build_object('work_order_id', w, 'step', 'material_received', 'material_text', '3 bars x 12 ft', 'client_event_id', 'evt-retry-1'));
  if r <> 'dup' then failures := failures || ('retry not idempotent: ' || r); end if;
  select count(*) into n from public.traveler_events where work_order_id = w;
  if n <> 1 then failures := failures || format('retry created %s events', n); end if;
  -- Server decides who and when (client values ignored).
  select count(*) into n from public.traveler_events where client_event_id = 'evt-retry-1' and user_id = u_ship and occurred_at >= now() - interval '1 minute';
  if n <> 1 then failures := failures || 'occurred_at / user_id not set by the server'::text; end if;

  r := pg_temp.scan(u_saw, jsonb_build_object('work_order_id', w, 'step', 'released_to_saw'));
  if r <> 'ok' then failures := failures || ('release to saw: ' || r); end if;
  -- Cutting can't finish until the Saw has logged the order quantity.
  r := pg_temp.scan(u_saw, jsonb_build_object('work_order_id', w, 'step', 'cut_complete'));
  if r not like 'Only 0 of 10 cut%' then failures := failures || ('cut short allowed: ' || r); end if;
  insert into public.parts (organization_id, work_order_id, name, part_number) values (oa, w, 'Part', 'PN-1') returning id into p;
  insert into public.production_logs (organization_id, department, user_id, work_order_id, part_id, pieces)
    values (oa, 'saw', u_saw, w, p, 10);
  r := pg_temp.scan(u_saw, jsonb_build_object('work_order_id', w, 'step', 'cut_complete', 'scrap_quantity', 1));
  if r <> 'ok' then failures := failures || ('cut complete: ' || r); end if;
  r := pg_temp.scan(u_saw, jsonb_build_object('work_order_id', w, 'step', 'ready_at_workstation', 'quantity', 4));
  if r not like '%machine or workstation%' then failures := failures || ('workstation not required: ' || r); end if;
  r := pg_temp.scan(u_saw, jsonb_build_object('work_order_id', w, 'step', 'ready_at_workstation', 'quantity', 4, 'machine_id', m));
  if r <> 'ok' then failures := failures || ('ready 4: ' || r); end if;
  -- Milling is not on this route.
  r := pg_temp.scan(u_sup, jsonb_build_object('work_order_id', w, 'step', 'received_at_milling', 'quantity', 4));
  if r not like '%doesn''t go to milling%' then failures := failures || ('milling allowed: ' || r); end if;
  -- Partial: shipping can't pass the step before it.
  r := pg_temp.scan(u_ship, jsonb_build_object('work_order_id', w, 'step', 'received_for_shipping', 'quantity', 5));
  if r not like 'Only 4 more%' then failures := failures || ('cap not enforced: ' || r); end if;
  r := pg_temp.scan(u_ship, jsonb_build_object('work_order_id', w, 'step', 'received_for_shipping', 'quantity', 4));
  if r <> 'ok' then failures := failures || ('receive for shipping: ' || r); end if;
  -- A saw operator can't ship.
  r := pg_temp.scan(u_saw, jsonb_build_object('work_order_id', w, 'step', 'shipped', 'quantity', 4));
  if r not like '%Shipping & receiving%' then failures := failures || ('saw op shipped: ' || r); end if;
  r := pg_temp.scan(u_ship, jsonb_build_object('work_order_id', w, 'step', 'shipped', 'quantity', 4, 'carrier', 'Purolator', 'tracking_number', 'X1'));
  if r <> 'ok' then failures := failures || ('ship 4: ' || r); end if;
  select count(*) into n from public.traveler_events where work_order_id = w and step = 'shipped' and ship_date is not null;
  if n <> 1 then failures := failures || 'ship_date not defaulted'::text; end if;

  -- ------------------------------------------------ supervisor exceptions
  r := pg_temp.scan(u_ship, jsonb_build_object('work_order_id', w, 'step', 'material_received', 'kind', 'reverse', 'reason', 'wrong job'));
  if r not like 'Only a supervisor%' then failures := failures || ('operator reversed: ' || r); end if;
  r := pg_temp.scan(u_sup, jsonb_build_object('work_order_id', w, 'step', 'ready_at_workstation', 'kind', 'close_step'));
  if r not like 'Write the reason%' then failures := failures || ('close without reason: ' || r); end if;
  r := pg_temp.scan(u_sup, jsonb_build_object('work_order_id', w, 'step', 'ready_at_workstation', 'kind', 'close_step', 'reason', 'Rest scrapped'));
  if r <> 'ok' then failures := failures || ('close short: ' || r); end if;
  select count(*) into n from public.traveler_events where work_order_id = w and kind = 'close_step' and exception_reason = 'Rest scrapped';
  if n <> 1 then failures := failures || 'close reason not stored'::text; end if;

  -- ------------------------------------------------ pre-cut route
  r := pg_temp.scan(u_saw, jsonb_build_object('work_order_id', w_pre, 'step', 'released_to_saw'));
  if r not like '%pre-cut%' then failures := failures || ('saw step on pre-cut: ' || r); end if;
  r := pg_temp.scan(u_ship, jsonb_build_object('work_order_id', w_pre, 'step', 'material_received', 'quantity', 6));
  if r <> 'ok' then failures := failures || ('pre-cut receive (no material text needed): ' || r); end if;
  r := pg_temp.scan(u_saw, jsonb_build_object('work_order_id', w_pre, 'step', 'ready_at_workstation', 'quantity', 7, 'location', 'Bench 2'));
  if r not like 'Only 6 more%' then failures := failures || ('pre-cut cap: ' || r); end if;
  r := pg_temp.scan(u_saw, jsonb_build_object('work_order_id', w_pre, 'step', 'ready_at_workstation', 'quantity', 6, 'location', 'Bench 2'));
  if r <> 'ok' then failures := failures || ('pre-cut ready: ' || r); end if;

  -- ------------------------------------------------ milling route
  r := pg_temp.scan(u_sup, jsonb_build_object('work_order_id', w_mill, 'step', 'received_at_milling', 'kind', 'override', 'quantity', 10, 'reason', 'Already at the mill'));
  if r <> 'ok' then failures := failures || ('milling override: ' || r); end if;

  -- ------------------------------------------------ append-only
  perform pg_temp.as_user(u_sup);
  begin
    update public.traveler_events set quantity = 99 where work_order_id = w;
    get diagnostics n = row_count;
    if n > 0 then failures := failures || 'authenticated UPDATE changed events'::text; end if;
  exception when others then null;
  end;
  begin
    delete from public.traveler_events where work_order_id = w;
    get diagnostics n = row_count;
    if n > 0 then failures := failures || 'authenticated DELETE removed events'::text; end if;
  exception when others then null;
  end;
  begin
    insert into public.traveler_events (organization_id, work_order_id, step, kind, user_id, client_event_id)
      values (oa, w, 'shipped', 'confirm', u_sup, 'direct-insert-1');
    failures := failures || 'direct INSERT allowed (must go through traveler_scan)'::text;
  exception when others then null;
  end;
  perform pg_temp.as_superuser();
  -- Even the database owner can't edit or delete one event.
  begin
    update public.traveler_events set quantity = 99 where work_order_id = w;
    failures := failures || 'superuser UPDATE allowed'::text;
  exception when others then null;
  end;
  begin
    delete from public.traveler_events where work_order_id = w;
    failures := failures || 'superuser DELETE allowed'::text;
  exception when others then null;
  end;
  -- Direct writes to travelers are blocked too.
  perform pg_temp.as_user(u_sup);
  begin
    update public.travelers set token_version = 99 where work_order_id = w;
    get diagnostics n = row_count;
    if n > 0 then failures := failures || 'authenticated UPDATE of travelers'::text; end if;
  exception when others then null;
  end;
  perform pg_temp.as_superuser();

  -- ------------------------------------------------ tokens
  perform pg_temp.as_user(u_ship);
  begin
    perform public.traveler_print_link(w);
    failures := failures || 'operator got a print link'::text;
  exception when others then null;
  end;
  perform pg_temp.as_user(u_sup);
  j := public.traveler_print_link(w);
  sid := j ->> 'short_id'; tok := j ->> 'token';
  if length(tok) <> 22 or sid !~ '^[a-z2-9]{8}$' then failures := failures || ('bad link ' || j::text); end if;
  if public.traveler_open(sid, tok) ->> 'token_status' <> 'valid' then failures := failures || 'fresh token not valid'::text; end if;
  if public.traveler_open(upper(sid), tok) ->> 'work_order_id' <> w::text then failures := failures || 'short id should be case-insensitive'::text; end if;
  if public.traveler_open(sid, 'x' || substr(tok, 2)) ->> 'token_status' <> 'invalid' then failures := failures || 'tampered token accepted'::text; end if;
  if public.traveler_open(sid, null) ->> 'token_status' <> 'none' then failures := failures || 'no-token status'::text; end if;
  tok2 := public.traveler_print_link(w, true) ->> 'token';
  if tok2 = tok then failures := failures || 'rotate kept the same token'::text; end if;
  if public.traveler_open(sid, tok) ->> 'token_status' <> 'replaced' then failures := failures || 'old token not marked replaced'::text; end if;
  if public.traveler_open(sid, tok2) ->> 'token_status' <> 'valid' then failures := failures || 'new token not valid'::text; end if;
  perform pg_temp.as_superuser();
  select count(*) into n from public.audit_log where organization_id = oa and table_name = 'travelers';
  if n <> 1 then failures := failures || 'rotation not audited'::text; end if;

  -- ------------------------------------------------ tenant isolation
  perform pg_temp.as_user(u_b);
  if public.traveler_open(sid, tok2) is not null then failures := failures || 'company B opened company A traveler'::text; end if;
  if public.traveler_state(w) is not null then failures := failures || 'company B read company A state'::text; end if;
  select count(*) into n from public.traveler_events where organization_id = oa;
  if n <> 0 then failures := failures || 'company B sees A events'::text; end if;
  begin
    perform public.traveler_print_link(w);
    failures := failures || 'company B printed A traveler'::text;
  exception when others then null;
  end;
  perform pg_temp.as_superuser();
  r := pg_temp.scan(u_b, jsonb_build_object('work_order_id', w, 'step', 'shipped', 'quantity', 1));
  if r not like '%not found%' then failures := failures || ('company B scanned A: ' || r); end if;
  -- Same client_event_id in another company is independent.
  r := pg_temp.scan(u_b, jsonb_build_object('work_order_id', wb, 'step', 'material_received', 'material_text', 'bar', 'client_event_id', 'evt-retry-1'));
  if r <> 'ok' then failures := failures || ('B event id collided with A: ' || r); end if;

  -- ------------------------------------------------ settings
  update public.org_settings set traveler_require_clock_in = true where organization_id = oa;
  r := pg_temp.scan(u_ship, jsonb_build_object('work_order_id', w_pre, 'step', 'material_received', 'quantity', 1));
  if r not like 'Clock in%' then failures := failures || ('clock-in setting ignored: ' || r); end if;
  update public.org_settings set traveler_require_clock_in = false, traveler_require_heat_lot = true where organization_id = oa;
  r := pg_temp.scan(u_ship, jsonb_build_object('work_order_id', w_pre, 'step', 'material_received', 'quantity', 1));
  if r not like '%heat / lot%' then failures := failures || ('heat/lot setting ignored: ' || r); end if;

  -- ------------------------------------------------ deleting a work order still works (cascade)
  delete from public.work_orders where id = w_mill;

  if array_length(failures, 1) > 0 then
    raise exception E'Traveler tests FAILED (% checks):\n  - %', array_length(failures, 1), array_to_string(failures, E'\n  - ');
  end if;
  raise notice 'Traveler tests passed.';
end
$test$;

rollback;
