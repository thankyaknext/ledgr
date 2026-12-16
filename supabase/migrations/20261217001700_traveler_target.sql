-- Traveler rule fixes (mirrors features/traveler/route.ts):
-- 1. Saw logs made before the traveler reaches the saw no longer open the
--    steps after cutting.
-- 2. When a step finishes short (a supervisor closed it with fewer
--    pieces than ordered), the steps after it only need that many pieces.
--    Adds "target" to app.traveler_state. Mirrors features/traveler/route.ts.
-- Replaces one function; no data changes.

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
  v_target int;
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
    -- A step before that finished short lowers what this step needs.
    v_target := case when prev is not null and (prev ->> 'done')::boolean and prev ->> 'counting' <> 'binary'
                     then least(wo.quantity_ordered, (prev ->> 'total')::int) else wo.quantity_ordered end;
    v_done := case when v_count = 'pieces' then v_total >= v_target or v_closed else v_any_after end;
    v_open := case when prev is null then true
                   when prev ->> 'counting' = 'binary' then (prev ->> 'done')::boolean
                   -- Saw logs can exist before the traveler reaches the saw.
                   when prev ->> 'counting' = 'cut' then (prev ->> 'done')::boolean or ((prev ->> 'open')::boolean and (prev ->> 'total')::int > 0)
                   else (prev ->> 'total')::int > 0 or (prev ->> 'done')::boolean end;
    v_cap := case when v_count <> 'pieces' or prev is null then null
                  when prev ->> 'counting' = 'binary' then wo.quantity_ordered
                  else (prev ->> 'total')::int end;

    prev := jsonb_build_object('step', s, 'counting', v_count, 'total', v_total, 'target', v_target, 'cap', v_cap, 'open', v_open, 'done', v_done,
                               'closedShort', v_count = 'pieces' and v_closed and v_total < v_target);
    out := out || jsonb_build_array(prev);
  end loop;
  return out;
end;
$$;
revoke all on function app.traveler_state(uuid) from public, anon;
