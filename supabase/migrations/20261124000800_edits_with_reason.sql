-- =============================================================================
-- Edits and soft deletes that carry a reason into the audit trail.
-- Each runs as the caller (security invoker), so RLS decides who may edit.
-- The reason is set with set_config(..., true) inside the same transaction
-- and picked up by app.audit_row().
-- =============================================================================

create or replace function public.update_production_log(p_id uuid, p_pieces int, p_notes text, p_reason text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count int;
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'A reason is required' using errcode = '23514';
  end if;
  perform set_config('app.audit_reason', p_reason, true);
  update public.production_logs
     set pieces = p_pieces, notes = nullif(p_notes, '')
   where id = p_id and deleted_at is null;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'You cannot edit this log' using errcode = '42501';
  end if;
end;
$$;

-- Whitelisted soft delete.
create or replace function public.soft_delete_record(p_table text, p_id uuid, p_reason text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count int;
begin
  if p_table not in ('production_logs', 'insert_changes', 'shim_logs', 'inspection_records', 'maintenance_logs', 'setups') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'A reason is required' using errcode = '23514';
  end if;
  perform set_config('app.audit_reason', p_reason, true);
  execute format('update public.%I set deleted_at = now() where id = $1 and deleted_at is null', p_table) using p_id;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'You cannot delete this record' using errcode = '42501';
  end if;
end;
$$;

-- Generic field edit with reason for the smaller log tables.
create or replace function public.update_record(p_table text, p_id uuid, p_changes jsonb, p_reason text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_allowed text[];
  v_sets text;
  v_count int;
begin
  v_allowed := case p_table
    when 'insert_changes' then array['insert_designation', 'grade', 'nose_radius', 'edge_number', 'reason', 'pieces_override', 'notes']
    when 'shim_logs' then array['items', 'reason', 'notes', 'location']
    when 'maintenance_logs' then array['type', 'description', 'downtime_minutes', 'performed_on']
    when 'inspection_measurements' then array['measured', 'note', 'instrument']
    else null end;
  if v_allowed is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'A reason is required' using errcode = '23514';
  end if;
  select string_agg(format('%I = (jsonb_populate_record(null::public.%I, $1)).%I', k, p_table, k), ', ')
    into v_sets
    from jsonb_object_keys(p_changes) k
   where k = any (v_allowed);
  if v_sets is null then
    raise exception 'Nothing to change' using errcode = '23514';
  end if;
  perform set_config('app.audit_reason', p_reason, true);
  execute format('update public.%I set %s where id = $2', p_table, v_sets) using p_changes, p_id;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'You cannot edit this record' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.update_production_log(uuid, int, text, text) from public, anon;
revoke all on function public.soft_delete_record(text, uuid, text) from public, anon;
revoke all on function public.update_record(text, uuid, jsonb, text) from public, anon;
grant execute on function public.update_production_log(uuid, int, text, text) to authenticated;
grant execute on function public.soft_delete_record(text, uuid, text) to authenticated;
grant execute on function public.update_record(text, uuid, jsonb, text) to authenticated;
