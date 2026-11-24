-- =============================================================================
-- Consistency + atomic writes for production logging.
-- =============================================================================

-- A part referenced together with a work order must belong to that work order.
alter table public.parts add constraint parts_org_wo_id_key unique (organization_id, work_order_id, id);
alter table public.production_logs
  add constraint production_logs_part_in_wo_fk foreign key (organization_id, work_order_id, part_id)
  references public.parts (organization_id, work_order_id, id);
alter table public.setups
  add constraint setups_part_in_wo_fk foreign key (organization_id, work_order_id, part_id)
  references public.parts (organization_id, work_order_id, id);
alter table public.inspection_records
  add constraint inspection_records_part_in_wo_fk foreign key (organization_id, work_order_id, part_id)
  references public.parts (organization_id, work_order_id, id);
alter table public.insert_changes
  add constraint insert_changes_part_in_wo_fk foreign key (organization_id, work_order_id, part_id)
  references public.parts (organization_id, work_order_id, id);
alter table public.shim_logs
  add constraint shim_logs_part_in_wo_fk foreign key (organization_id, work_order_id, part_id)
  references public.parts (organization_id, work_order_id, id);

-- Atomic production log (+ optional cut details). Runs as the caller: RLS applies.
-- Idempotent: the same idempotency_key returns the original row id.
create or replace function public.log_production(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_org uuid := (p ->> 'organization_id')::uuid;
  v_key text := p ->> 'idempotency_key';
  v_id uuid;
  c jsonb := p -> 'cut';
begin
  if v_key is not null then
    select id into v_id from public.production_logs where organization_id = v_org and idempotency_key = v_key;
    if v_id is not null then return v_id; end if;
  end if;

  insert into public.production_logs (organization_id, department, work_order_id, part_id, machine_id, setup_id, pieces, notes, idempotency_key)
  values (
    v_org, p ->> 'department', (p ->> 'work_order_id')::uuid, (p ->> 'part_id')::uuid,
    nullif(p ->> 'machine_id', '')::uuid, nullif(p ->> 'setup_id', '')::uuid,
    (p ->> 'pieces')::int, nullif(p ->> 'notes', ''), v_key)
  returning id into v_id;

  if c is not null and jsonb_typeof(c) = 'object' then
    insert into public.cut_details (log_id, organization_id, shape, unit, diameter, across_flats, thickness, width,
                                    outer_diameter, wall, length, material_grade, heat_lot)
    values (v_id, v_org, (c ->> 'shape')::public.stock_shape, coalesce(c ->> 'unit', 'in')::public.length_unit,
            (c ->> 'diameter')::numeric, (c ->> 'across_flats')::numeric, (c ->> 'thickness')::numeric,
            (c ->> 'width')::numeric, (c ->> 'outer_diameter')::numeric, (c ->> 'wall')::numeric,
            (c ->> 'length')::numeric, nullif(c ->> 'material_grade', ''), nullif(c ->> 'heat_lot', ''));
  end if;
  return v_id;
end;
$$;
revoke all on function public.log_production(jsonb) from public, anon;
grant execute on function public.log_production(jsonb) to authenticated;

-- Search work orders + parts for the job picker (RLS applies via invoker).
create or replace function public.search_jobs(p_org uuid, p_query text, p_include_closed boolean default false, p_limit int default 20)
returns table (part_id uuid, work_order_id uuid, work_order_number text, customer text, part_number text, part_name text,
               due_date date, status public.work_order_status, quantity int)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id, w.id, w.number, w.customer, p.part_number, p.name, w.due_date, w.status, coalesce(p.quantity, w.quantity_ordered)
    from public.parts p
    join public.work_orders w on w.organization_id = p.organization_id and w.id = p.work_order_id
   where p.organization_id = p_org
     and (p_include_closed or w.status not in ('completed', 'cancelled'))
     and (coalesce(trim(p_query), '') = ''
          or w.number ilike '%' || trim(p_query) || '%'
          or p.part_number ilike '%' || trim(p_query) || '%'
          or p.name ilike '%' || trim(p_query) || '%'
          or coalesce(w.customer, '') ilike '%' || trim(p_query) || '%')
   order by (w.number ilike trim(p_query) || '%' or p.part_number ilike trim(p_query) || '%') desc,
            w.due_date nulls last, w.number, p.part_number
   limit least(greatest(p_limit, 1), 50)
$$;
grant execute on function public.search_jobs(uuid, text, boolean, int) to authenticated;
