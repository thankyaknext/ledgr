-- =============================================================================
-- Tenant isolation test suite.
--
-- Builds two organizations (A and B) with a row in every business table, then
-- signs in as an ADMIN of organization A (the most privileged non-owner role)
-- and proves, for EVERY table and view in `public` that has organization_id
-- (discovered automatically, so new tables are covered without editing this file):
--   * SELECT sees zero rows of B
--   * UPDATE / DELETE touch zero rows of B
--   * INSERT of a B row is rejected
--   * an A row cannot be moved into B
-- Plus: RPCs, storage, revocation-takes-effect-immediately, and role checks.
--
-- Runs in a transaction that is rolled back. Any failure raises an exception.
-- Usage: psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_isolation.sql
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

do $test$
declare
  ua uuid := gen_random_uuid();   -- admin of A
  uo uuid := gen_random_uuid();   -- operator of A
  ub uuid := gen_random_uuid();   -- admin of B
  oa uuid; ob uuid;
  t record;
  r record;
  n bigint;
  rc bigint;
  v_json jsonb;
  v_ok boolean;
  v_state text;
  failures text[] := '{}';
  checked int := 0;
  ma uuid; mb uuid; wa uuid; wb uuid; pa uuid; pb uuid; la uuid; lb uuid; ta uuid; tb uuid;
  sa uuid; sb uuid; ca uuid; cb uuid; ra uuid; rb uuid; ea uuid; eb uuid; sia uuid; sib uuid;
begin
  -- ---------------------------------------------------------------- fixtures
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (ua, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a-admin@test.invalid', '', now(), '{}', '{"full_name":"A Admin"}', now(), now()),
    (uo, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a-op@test.invalid', '', now(), '{}', '{"full_name":"A Operator"}', now(), now()),
    (ub, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-b-admin@test.invalid', '', now(), '{}', '{"full_name":"B Admin"}', now(), now());

  insert into public.organizations (name, slug) values ('RLS Org A', 'rls-org-a-' || substr(md5(random()::text), 1, 6)) returning id into oa;
  insert into public.organizations (name, slug) values ('RLS Org B', 'rls-org-b-' || substr(md5(random()::text), 1, 6)) returning id into ob;
  perform app.init_organization(oa);
  perform app.init_organization(ob);
  insert into public.memberships (organization_id, user_id, role) values (oa, ua, 'admin'), (oa, uo, 'operator'), (ob, ub, 'admin');
  insert into public.membership_departments (organization_id, membership_id, department)
    select organization_id, id, 'turning' from public.memberships where user_id in (uo, ub);

  foreach v_state in array array['A', 'B'] loop
    declare
      o uuid := case v_state when 'A' then oa else ob end;
      u uuid := case v_state when 'A' then uo else ub end;
      m uuid; w uuid; p uuid; l uuid; tl uuid; s uuid; c uuid; rr uuid; e uuid; si uuid;
    begin
      insert into public.sites (organization_id, name, lat, lng, radius_m) values (o, 'Shop', 53.3, -113.5, 100) returning id into si;
      insert into public.user_devices (organization_id, user_id, device_hash) values (o, u, 'dev-' || v_state);
      insert into public.time_entries (organization_id, user_id, site_id, clock_in_at, clock_out_at, status)
        values (o, u, si, now() - interval '9 hours', now() - interval '1 hour', 'closed') returning id into e;
      insert into public.clock_attempts (organization_id, user_id, action, idempotency_key, result, ok)
        values (o, u, 'in', 'key-' || v_state || gen_random_uuid(), '{}', true);
      insert into public.time_correction_requests (organization_id, user_id, time_entry_id, requested_clock_in, reason)
        values (o, u, e, now() - interval '9 hours', 'test');
      insert into public.machines (organization_id, department, name) values (o, 'turning', 'Lathe ' || v_state) returning id into m;
      insert into public.work_orders (organization_id, number, quantity_ordered) values (o, 'WO-' || v_state, 10) returning id into w;
      insert into public.parts (organization_id, work_order_id, name, part_number) values (o, w, 'Part', 'PN-1') returning id into p;
      insert into public.production_logs (organization_id, department, user_id, work_order_id, part_id, machine_id, pieces)
        values (o, 'turning', u, w, p, m, 5) returning id into l;
      insert into public.cut_details (log_id, organization_id, shape, diameter, length) values (l, o, 'round', 1, 6);
      insert into public.tools (organization_id, machine_id, station, description) values (o, m, 'T01', 'Rough') returning id into tl;
      insert into public.insert_changes (organization_id, tool_id, machine_id, changed_by, insert_designation) values (o, tl, m, u, 'CNMG');
      insert into public.setups (organization_id, part_id, work_order_id, machine_id, part_number, set_up_by) values (o, p, w, m, 'PN-1', u) returning id into s;
      insert into public.setup_photos (organization_id, setup_id, storage_path, uploaded_by) values (o, s, o::text || '/x.jpg', u);
      insert into public.shim_logs (organization_id, machine_id, tool_id, location, items, recorded_by) values (o, m, tl, 'tool_height', '[{"thickness":0.002,"quantity":1}]', u);
      insert into public.inspection_characteristics (organization_id, part_number, name, nominal, lower_tol, upper_tol) values (o, 'PN-1', 'OD', 1, -0.001, 0.001) returning id into c;
      insert into public.inspection_records (organization_id, type, work_order_id, part_id, inspected_by) values (o, 'first_run', w, p, u) returning id into rr;
      insert into public.inspection_measurements (organization_id, record_id, characteristic_id, measured) values (o, rr, c, 1);
      insert into public.maintenance_logs (organization_id, machine_id, type, description, technician_id) values (o, m, 'repair', 'test', u);
      insert into public.machine_checks (organization_id, machine_id, check_date, items, checked_by) values (o, m, current_date, '[{"key":"coolant","label":"Coolant","status":"ok"}]', u);
      -- travelers row is created by trigger with the work order
      insert into public.traveler_events (organization_id, work_order_id, step, kind, user_id, client_event_id)
        values (o, w, 'material_received', 'confirm', u, 'rls-fixture-' || v_state);
      insert into public.work_order_sheets (organization_id, work_order_id, storage_path, file_name, size_bytes, page_count, uploaded_by)
        values (o, w, o::text || '/work-orders/x.pdf', 'x.pdf', 10, 1, u);
      update public.work_orders set notes = 'audited' where id = w; -- creates an audit_log row
      insert into storage.objects (bucket_id, name, owner_id) values ('shop-photos', o::text || '/rls-test.jpg', u::text);
      if v_state = 'A' then wa := w; pa := p; ma := m; la := l; ta := tl; sa := s; ca := c; ra := rr; ea := e; sia := si;
      else wb := w; pb := p; mb := m; lb := l; tb := tl; sb := s; cb := c; rb := rr; eb := e; sib := si; end if;
    end;
  end loop;

  -- -------------------------------------------- per-table isolation (admin A)
  for t in
    select c.table_name, tb.table_type,
           exists (select 1 from information_schema.columns k where k.table_schema = 'public' and k.table_name = c.table_name and k.column_name = 'id') as has_id
      from information_schema.columns c
      join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name
     where c.table_schema = 'public' and c.column_name = 'organization_id'
     order by c.table_name
  loop
    checked := checked + 1;
    perform pg_temp.as_superuser();
    execute format('select to_jsonb(x) from public.%I x where organization_id = $1 limit 1', t.table_name) into v_json using ob;
    if v_json is null and t.table_type = 'BASE TABLE' then
      failures := failures || format('%s: fixture missing for org B', t.table_name);
    end if;

    perform pg_temp.as_user(ua);

    -- SELECT
    execute format('select count(*) from public.%I where organization_id = $1', t.table_name) into n using ob;
    if n <> 0 then failures := failures || format('%s: SELECT leaked %s row(s) of org B', t.table_name, n); end if;

    if t.table_type = 'BASE TABLE' then
      -- UPDATE
      begin
        execute format('update public.%I set organization_id = organization_id where organization_id = $1', t.table_name) using ob;
        get diagnostics rc = row_count;
        if rc <> 0 then failures := failures || format('%s: UPDATE touched %s row(s) of org B', t.table_name, rc); end if;
      exception when others then null; -- denied outright: fine
      end;
      -- DELETE
      begin
        execute format('delete from public.%I where organization_id = $1', t.table_name) using ob;
        get diagnostics rc = row_count;
        if rc <> 0 then failures := failures || format('%s: DELETE removed %s row(s) of org B', t.table_name, rc); end if;
      exception when others then null;
      end;
      -- INSERT a copy of a B row
      if v_json is not null then
        if t.has_id then v_json := v_json || jsonb_build_object('id', gen_random_uuid()); end if;
        v_ok := false;
        begin
          execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)', t.table_name, t.table_name) using v_json;
          v_ok := true;
        exception when others then
          get stacked diagnostics v_state = returned_sqlstate;
        end;
        if v_ok then failures := failures || format('%s: INSERT into org B succeeded', t.table_name); end if;
      end if;
      -- MOVE an A row into B
      begin
        execute format('update public.%I set organization_id = $1 where organization_id = $2', t.table_name) using ob, oa;
        get diagnostics rc = row_count;
        if rc <> 0 then failures := failures || format('%s: moved %s row(s) from A into B', t.table_name, rc); end if;
      exception when others then null;
      end;
    end if;
  end loop;

  -- ----------------------------------------------- tables without the column
  perform pg_temp.as_user(ua);
  select count(*) into n from public.organizations where id = ob;
  if n <> 0 then failures := failures || 'organizations: org B visible'::text; end if;
  select count(*) into n from public.profiles where id = ub;
  if n <> 0 then failures := failures || 'profiles: user of org B visible'::text; end if;
  select count(*) into n from public.auth_failures;
  if n <> 0 then failures := failures || 'auth_failures: readable by users'::text; end if;
  select count(*) into n from storage.objects where name like ob::text || '/%';
  if n <> 0 then failures := failures || 'storage: org B objects visible'::text; end if;
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('shop-photos', ob::text || '/evil.jpg', ua::text);
    failures := failures || 'storage: upload into org B folder succeeded'::text;
  exception when others then null;
  end;

  -- Sanity: the test is not vacuous (A sees its own data).
  select count(*) into n from public.work_orders where organization_id = oa;
  if n = 0 then failures := failures || 'sanity: admin A cannot see own work orders'::text; end if;

  -- ------------------------------------------------------------------- RPCs
  begin
    perform public.clock_punch(ua, oa, 'in', 53.3, -113.5, 5, null, null, null, null, 'x', 'ua', null, null, gen_random_uuid()::text);
    failures := failures || 'clock_punch: callable by authenticated users'::text;
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.current_presence_code(ob);
    failures := failures || 'current_presence_code: returned org B code'::text;
  exception when others then null;
  end;
  select count(*) into n from public.search_jobs(ob, '', true, 50);
  if n <> 0 then failures := failures || 'search_jobs: returned org B jobs'::text; end if;
  begin
    perform public.record_inspection(ob, 'first_run', wb, pb, null, null, null, 1, '', jsonb_build_array(jsonb_build_object('characteristic_id', cb, 'measured', 1)), gen_random_uuid()::text);
    failures := failures || 'record_inspection: wrote into org B'::text;
  exception when others then null;
  end;
  begin
    perform public.review_time_entry(eb, 'x');
    failures := failures || 'review_time_entry: reviewed org B entry'::text;
  exception when others then null;
  end;
  begin
    perform public.correct_time_entry(eb, now() - interval '2 hours', now() - interval '1 hour', 'evil');
    failures := failures || 'correct_time_entry: corrected org B entry'::text;
  exception when others then null;
  end;
  begin
    perform public.clone_setup(sb, wa, pa, null);
    failures := failures || 'clone_setup: cloned an org B setup'::text;
  exception when others then null;
  end;
  begin
    perform public.soft_delete_record('production_logs', lb, 'evil');
    failures := failures || 'soft_delete_record: deleted org B log'::text;
  exception when others then null;
  end;
  begin
    perform public.update_production_log(lb, 99, '', 'evil');
    failures := failures || 'update_production_log: edited org B log'::text;
  exception when others then null;
  end;
  begin
    perform public.approve_first_run(rb);
    failures := failures || 'approve_first_run: approved org B record'::text;
  exception when others then null;
  end;
  begin
    perform public.bootstrap_organization(ua, 'x', 'x-slug', 'x');
    failures := failures || 'bootstrap_organization: callable by authenticated users'::text;
  exception when insufficient_privilege then null;
  end;

  -- ------------------------------------------------------- role enforcement
  perform pg_temp.as_user(uo); -- operator of A
  begin
    update public.sites set radius_m = 5000 where id = sia;
    get diagnostics rc = row_count;
    if rc <> 0 then failures := failures || 'roles: operator changed a geofence'::text; end if;
  exception when others then null;
  end;
  begin
    insert into public.time_entries (organization_id, user_id, clock_in_at) values (oa, uo, now() - interval '8 hours');
    failures := failures || 'roles: operator inserted a time entry directly'::text;
  exception when others then null;
  end;
  begin
    update public.memberships set role = 'admin' where user_id = uo;
    get diagnostics rc = row_count;
    if rc <> 0 then failures := failures || 'roles: operator promoted themselves'::text; end if;
  exception when others then null;
  end;
  begin
    perform public.approve_first_run(ra);
    failures := failures || 'roles: operator approved a first run'::text;
  exception when others then null;
  end;
  begin
    update public.inspection_records set approved_by = uo, approved_at = now() where id = ra;
    failures := failures || 'roles: operator self-approved via UPDATE'::text;
  exception when others then null;
  end;
  begin
    update public.production_logs set logged_at = now() - interval '30 days' where id = la;
    failures := failures || 'roles: log timestamp could be changed'::text;
  exception when others then null;
  end;
  -- Signed daily checklists are immutable, even for the operator who signed.
  update public.machine_checks set notes = 'changed later' where organization_id = oa;
  get diagnostics rc = row_count;
  if rc <> 0 then failures := failures || 'checklist: signed checklist was edited'::text; end if;
  delete from public.machine_checks where organization_id = oa;
  get diagnostics rc = row_count;
  if rc <> 0 then failures := failures || 'checklist: signed checklist was deleted'::text; end if;
  -- No pieces on a lathe without today's checklist.
  perform pg_temp.as_superuser();
  declare m2 uuid;
  begin
    insert into public.machines (organization_id, department, name) values (oa, 'turning', 'Unchecked lathe') returning id into m2;
    perform pg_temp.as_user(uo);
    begin
      insert into public.production_logs (organization_id, department, user_id, work_order_id, part_id, machine_id, pieces)
        values (oa, 'turning', uo, wa, pa, m2, 1);
      failures := failures || 'checklist: pieces logged on an unchecked lathe'::text;
    exception when others then null;
    end;
  end;
  -- A reported problem blocks the lathe until a supervisor clears it.
  perform pg_temp.as_superuser();
  declare m3 uuid; c3 uuid;
  begin
    insert into public.machines (organization_id, department, name) values (oa, 'turning', 'Lathe with a problem') returning id into m3;
    insert into public.machine_checks (organization_id, machine_id, check_date, items, notes, checked_by)
      values (oa, m3, app.org_today(oa), '[{"key":"conveyor","label":"Conveyor","status":"issue"}]', 'Conveyor jammed', uo) returning id into c3;
    perform pg_temp.as_user(uo);
    begin
      insert into public.production_logs (organization_id, department, user_id, work_order_id, part_id, machine_id, pieces) values (oa, 'turning', uo, wa, pa, m3, 1);
      failures := failures || 'clearance: pieces logged on a lathe with an uncleared problem'::text;
    exception when others then null;
    end;
    begin
      perform public.clear_machine_check(c3, 'operator says fine');
      failures := failures || 'clearance: an operator cleared a problem'::text;
    exception when others then null;
    end;
    perform pg_temp.as_superuser();
    update public.memberships set active = true where user_id = ua and organization_id = oa;
    perform pg_temp.as_user(ua); -- admin of A
    perform public.clear_machine_check(c3, 'Fuse replaced, tested');
    perform pg_temp.as_user(uo);
    begin
      insert into public.production_logs (organization_id, department, user_id, work_order_id, part_id, machine_id, pieces) values (oa, 'turning', uo, wa, pa, m3, 1);
    exception when others then
      failures := failures || ('clearance: still blocked after a supervisor cleared it: ' || sqlerrm)::text;
    end;
  end;
  -- Machine status: anyone in the department can take a lathe out; only a supervisor returns it.
  perform pg_temp.as_superuser();
  declare m4 uuid;
  begin
    insert into public.machines (organization_id, department, name) values (oa, 'turning', 'Status lathe') returning id into m4;
    insert into public.machine_checks (organization_id, machine_id, check_date, items, checked_by)
      values (oa, m4, app.org_today(oa), '[{"key":"coolant","label":"Coolant","status":"ok"}]', uo);
    perform pg_temp.as_user(uo);
    perform public.set_machine_status(m4, 'crashed', 'Turret crash');
    begin
      insert into public.production_logs (organization_id, department, user_id, work_order_id, part_id, machine_id, pieces) values (oa, 'turning', uo, wa, pa, m4, 1);
      failures := failures || 'status: pieces logged on a crashed lathe'::text;
    exception when others then null;
    end;
    begin
      perform public.set_machine_status(m4, 'active', 'looks fine');
      failures := failures || 'status: an operator put a crashed lathe back to available'::text;
    exception when others then null;
    end;
    begin
      perform public.set_machine_status(mb, 'crashed', 'other org');
      failures := failures || 'status: changed another organization''s machine'::text;
    exception when others then null;
    end;
    perform pg_temp.as_user(ua);
    perform public.set_machine_status(m4, 'active', 'Repaired');
    perform pg_temp.as_user(uo);
    begin
      insert into public.production_logs (organization_id, department, user_id, work_order_id, part_id, machine_id, pieces) values (oa, 'turning', uo, wa, pa, m4, 1);
    exception when others then
      failures := failures || ('status: still blocked after a supervisor restored it: ' || sqlerrm)::text;
    end;
  end;
  select count(*) into n from public.org_secrets;
  if n <> 0 then failures := failures || 'roles: presence secret readable'::text; end if;

  -- ---------------------------------------- revocation is immediate (no JWT wait)
  perform pg_temp.as_superuser();
  update public.memberships set active = false where user_id = ua and organization_id = oa;
  perform pg_temp.as_user(ua);
  select count(*) into n from public.work_orders where organization_id = oa;
  if n <> 0 then failures := failures || 'revocation: deactivated admin still sees data'::text; end if;

  perform pg_temp.as_superuser();
  if cardinality(failures) > 0 then
    raise exception E'RLS isolation FAILED (% checks):\n  - %', cardinality(failures), array_to_string(failures, E'\n  - ');
  end if;
  raise notice 'RLS isolation passed: % tables/views with organization_id checked, plus RPC, storage, role and revocation checks.', checked;
end
$test$;

rollback;
