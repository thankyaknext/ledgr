-- =============================================================================
-- Trusted shop network: punches made on the shop's own internet connection are
-- accepted when GPS is too weak (desktops, steel buildings), as long as the
-- reading is consistent with being at the site. Every entry records how it
-- was verified.
-- =============================================================================

alter table public.org_settings add column trusted_networks cidr[] not null default '{}'
  check (cardinality(trusted_networks) <= 20);
comment on column public.org_settings.trusted_networks is
  'Public addresses of the shop internet connection(s). IPv4 as /32, IPv6 as /64 prefixes.';

alter table public.time_entries
  add column in_verified_by text check (in_verified_by in ('gps', 'shop_network', 'manual')),
  add column out_verified_by text check (out_verified_by in ('gps', 'shop_network', 'manual'));

create or replace function public.clock_punch(
  p_user_id         uuid,
  p_org             uuid,
  p_action          text,
  p_lat             double precision,
  p_lng             double precision,
  p_accuracy        double precision,
  p_altitude        double precision,
  p_altitude_accuracy double precision,
  p_heading         double precision,
  p_speed           double precision,
  p_device_hash     text,
  p_user_agent      text,
  p_ip              inet,
  p_presence_code   text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s            public.org_settings;
  v_site       record;
  v_open       public.time_entries;
  v_prev       record;
  v_flags      text[] := '{}';
  v_result     jsonb;
  v_existing   jsonb;
  v_max_acc    double precision;
  v_inside     boolean;
  v_on_network boolean := false;
  v_verified   text := 'gps';
  v_entry_id   uuid;
  v_epoch      bigint := floor(extract(epoch from now()));
  v_window     bigint;
  v_count      int;
  v_known_dev  boolean;
  v_any_dev    boolean;
  v_km         double precision;
  v_hours      double precision;
begin
  if p_action not in ('in', 'out') then
    raise exception 'Invalid action';
  end if;
  if p_idempotency_key is null or char_length(p_idempotency_key) < 8 then
    raise exception 'Missing idempotency key';
  end if;

  -- Serialize punches per user.
  perform pg_advisory_xact_lock(hashtext('clock:' || p_user_id::text));

  -- Idempotency: replay the earlier answer for the same key.
  select result into v_existing from public.clock_attempts
   where organization_id = p_org and idempotency_key = p_idempotency_key;
  if v_existing is not null then
    return v_existing || jsonb_build_object('replayed', true);
  end if;

  if not exists (select 1 from public.memberships where organization_id = p_org and user_id = p_user_id and active) then
    raise exception 'Not a member of this organization' using errcode = '42501';
  end if;

  -- Rate limit: max 6 attempts per user per minute.
  select count(*) into v_count from public.clock_attempts
   where user_id = p_user_id and created_at > now() - interval '60 seconds';
  if v_count >= 6 then
    return jsonb_build_object('ok', false, 'code', 'rate_limited',
      'message', 'Too many attempts. Wait a minute and try again.');
  end if;

  select * into s from public.org_settings where organization_id = p_org;

  perform public.flag_stale_time_entries(p_org);

  select * into v_open from public.time_entries
   where organization_id = p_org and user_id = p_user_id and clock_out_at is null;

  if p_action = 'in' and v_open.id is not null then
    v_result := jsonb_build_object('ok', false, 'code', 'already_in',
      'message', 'You are already clocked in.', 'entry_id', v_open.id);
  elsif p_action = 'out' and v_open.id is null then
    v_result := jsonb_build_object('ok', false, 'code', 'not_in',
      'message', 'You are not clocked in.');
  elsif p_lat is null or p_lng is null or p_accuracy is null
        or p_lat not between -90 and 90 or p_lng not between -180 and 180 or p_accuracy < 0 then
    v_result := jsonb_build_object('ok', false, 'code', 'no_location',
      'message', 'We could not read your location. Try again.');
  end if;

  if v_result is null then
    -- Nearest active site.
    -- Best-matching active site: the one the reading is deepest inside (or closest to).
    select st.id, st.name, st.shape, st.radius_m::double precision as radius_m,
           coalesce(st.max_accuracy_m, s.max_accuracy_m)::double precision as max_acc,
           app.haversine_m(p_lat, p_lng, st.lat, st.lng) as distance_m,
           app.site_reach_m(p_lat, p_lng, st.lat, st.lng, st.shape) as reach_m,
           app.site_gap_m(p_lat, p_lng, st.lat, st.lng, st.radius_m::double precision, st.shape) as gap_m
      into v_site
      from public.sites st
     where st.organization_id = p_org and st.active
     order by app.site_gap_m(p_lat, p_lng, st.lat, st.lng, st.radius_m::double precision, st.shape)
     limit 1;

    if v_site.id is null then
      v_result := jsonb_build_object('ok', false, 'code', 'no_sites',
        'message', 'No work sites are set up yet. Ask an admin to add one.');
    else
      v_max_acc := v_site.max_acc;
      v_inside := app.inside_fence(v_site.reach_m, p_accuracy, v_site.radius_m, s.geofence_mode);
      -- On the shop's own internet connection (an admin-trusted address)?
      v_on_network := p_ip is not null and exists (
        select 1 from unnest(s.trusted_networks) n where p_ip <<= n);
      if (p_accuracy > v_max_acc or not v_inside) and v_on_network
         and v_site.gap_m <= least(p_accuracy, 5000) then
        -- GPS is too weak to prove presence, but the punch comes from the shop's
        -- connection and the reading is consistent with being at this site.
        v_verified := 'shop_network';
      elsif p_accuracy > v_max_acc then
        v_result := jsonb_build_object('ok', false, 'code', 'poor_accuracy',
          'approximate', p_accuracy >= 1000,
          'message', case when p_accuracy >= 1000
            then format('Your device is only sharing an approximate location (about %s). Turn on precise location and try again.', app.round_friendly(p_accuracy))
            else format('Your location is too imprecise (about %s m) to confirm you are at the shop.', round(p_accuracy)) end,
          'accuracy_m', round(p_accuracy::numeric, 1), 'max_accuracy_m', v_max_acc,
          'site_name', v_site.name, 'distance_m', round(v_site.distance_m::numeric, 1));
      elsif not v_inside then
        v_result := jsonb_build_object('ok', false, 'code', 'outside',
          'message', case
            when v_site.gap_m > 0 then
              format('You are about %s from %s. Move closer and try again.',
                     app.round_friendly(v_site.gap_m), v_site.name)
            else
              format('You are near the edge of %s and your location is not precise enough (about %s m). Move further inside and try again.',
                     v_site.name, round(p_accuracy))
          end,
          'site_name', v_site.name, 'distance_m', round(v_site.distance_m::numeric, 1),
          'radius_m', v_site.radius_m, 'accuracy_m', round(p_accuracy::numeric, 1));
      end if;
    end if;
  end if;

  -- Presence code (optional factor).
  if v_result is null and s.presence_code_enabled then
    v_window := v_epoch / s.presence_code_period_s;
    if p_presence_code is null
       or (p_presence_code <> app.presence_code_for(p_org, v_window)
           and p_presence_code <> app.presence_code_for(p_org, v_window - 1)) then
      v_result := jsonb_build_object('ok', false, 'code', 'presence_code',
        'message', case when p_presence_code is null or p_presence_code = ''
                        then 'Enter the code shown on the shop entrance screen.'
                        else 'That code is wrong or expired. Check the entrance screen and try again.' end);
    end if;
  end if;

  if v_result is null then
    -- ---- Anomaly flags (mark for review, never silently block) -----------
    -- 1. Identical coordinates seen in 3+ earlier punches (any user, 30 days).
    select count(*) into v_count from public.time_entries t
     where t.organization_id = p_org and t.clock_in_at > now() - interval '30 days'
       and ((t.in_lat = p_lat and t.in_lng = p_lng) or (t.out_lat = p_lat and t.out_lng = p_lng));
    if v_count >= 2 then v_flags := array_append(v_flags, 'identical_coordinates'); end if;

    -- 2. Suspiciously perfect accuracy (real phones rarely report <= 1 m).
    if p_accuracy <= 1 then v_flags := array_append(v_flags, 'perfect_accuracy'); end if;

    -- 3. GPS-grade accuracy but no altitude: real GPS fixes include altitude.
    if p_accuracy < 10 and p_altitude is null and p_altitude_accuracy is null then
      v_flags := array_append(v_flags, 'missing_sensor_fields');
    end if;

    -- 4. Impossible travel since the user's previous punch.
    select lat, lng, at into v_prev from (
      select t.in_lat as lat, t.in_lng as lng, t.clock_in_at as at from public.time_entries t
       where t.user_id = p_user_id and t.organization_id = p_org and t.in_lat is not null
      union all
      select t.out_lat, t.out_lng, t.clock_out_at from public.time_entries t
       where t.user_id = p_user_id and t.organization_id = p_org and t.out_lat is not null
    ) x order by at desc limit 1;
    if v_prev.at is not null then
      v_km := app.haversine_m(v_prev.lat, v_prev.lng, p_lat, p_lng) / 1000.0;
      v_hours := greatest(extract(epoch from now() - v_prev.at) / 3600.0, 1.0 / 3600.0);
      if v_km > 5 and v_km / v_hours > 250 then
        v_flags := array_append(v_flags, 'impossible_travel');
      end if;
    end if;

    -- 5. Unregistered device (the user's first device registers silently).
    if p_device_hash is not null then
      select exists (select 1 from public.user_devices where organization_id = p_org and user_id = p_user_id and device_hash = p_device_hash),
             exists (select 1 from public.user_devices where organization_id = p_org and user_id = p_user_id)
        into v_known_dev, v_any_dev;
      if not v_known_dev then
        if v_any_dev then v_flags := array_append(v_flags, 'new_device'); end if;
        insert into public.user_devices (organization_id, user_id, device_hash, user_agent)
        values (p_org, p_user_id, p_device_hash, left(p_user_agent, 400));
      else
        update public.user_devices set last_seen_at = now()
         where organization_id = p_org and user_id = p_user_id and device_hash = p_device_hash;
      end if;
    else
      v_flags := array_append(v_flags, 'missing_device_id');
    end if;

    perform set_config('app.actor_id', p_user_id::text, true);

    if p_action = 'in' then
      insert into public.time_entries (
        organization_id, user_id, site_id, status, clock_in_at,
        in_lat, in_lng, in_accuracy_m, in_altitude, in_heading, in_distance_m,
        in_user_agent, in_device_hash, in_ip, in_verified_by, flags)
      values (
        p_org, p_user_id, v_site.id,
        case when cardinality(v_flags) > 0 then 'needs_review' else 'open' end::public.time_entry_status,
        now(), p_lat, p_lng, p_accuracy, p_altitude, p_heading, v_site.distance_m,
        left(p_user_agent, 400), p_device_hash, p_ip, v_verified, v_flags)
      returning id into v_entry_id;
    else
      update public.time_entries t set
        clock_out_at = now(),
        out_site_id = v_site.id,
        out_lat = p_lat, out_lng = p_lng, out_accuracy_m = p_accuracy,
        out_altitude = p_altitude, out_heading = p_heading, out_distance_m = v_site.distance_m,
        out_user_agent = left(p_user_agent, 400), out_device_hash = p_device_hash, out_ip = p_ip,
        out_verified_by = v_verified,
        flags = array(select distinct unnest(t.flags || v_flags)),
        status = case
          when t.status = 'needs_review' or cardinality(v_flags) > 0 then 'needs_review'
          else 'closed' end::public.time_entry_status
      where t.id = v_open.id
      returning id into v_entry_id;
    end if;

    v_result := jsonb_build_object(
      'ok', true,
      'code', case p_action when 'in' then 'clocked_in' else 'clocked_out' end,
      'message', format('%s at %s%s.',
                        case p_action when 'in' then 'Clocked in' else 'Clocked out' end, v_site.name,
                        case when v_verified = 'shop_network' then ' (verified by shop network)' else '' end),
      'verified_by', v_verified,
      'entry_id', v_entry_id,
      'site_name', v_site.name,
      'distance_m', round(v_site.distance_m::numeric, 1),
      'accuracy_m', round(p_accuracy::numeric, 1),
      'flags', to_jsonb(v_flags),
      'at', now());
  end if;

  insert into public.clock_attempts (organization_id, user_id, action, idempotency_key, result, ok, lat, lng, accuracy_m, ip)
  values (p_org, p_user_id, p_action, p_idempotency_key, v_result, (v_result ->> 'ok')::boolean, p_lat, p_lng, p_accuracy, p_ip);

  return v_result;
end;
$$;

revoke all on function public.clock_punch(uuid, uuid, text, double precision, double precision, double precision, double precision, double precision, double precision, double precision, text, text, inet, text, text) from public, anon, authenticated;
grant execute on function public.clock_punch(uuid, uuid, text, double precision, double precision, double precision, double precision, double precision, double precision, double precision, text, text, inet, text, text) to service_role;

-- Add a trusted network: an address ("203.0.113.7", "2001:db8::5") or a range
-- ("203.0.113.0/29"). A bare IPv6 address is widened to its /64, because each
-- phone on the same Wi-Fi gets its own IPv6 address within that prefix.
create or replace function public.trust_network(p_org uuid, p_value text)
returns cidr
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inet inet;
  v_net cidr;
begin
  if not app.has_min_role(p_org, 'admin') then
    raise exception 'Only an admin can change trusted networks' using errcode = '42501';
  end if;
  begin
    v_inet := trim(p_value)::inet;
  exception when others then
    raise exception 'That is not a valid internet address' using errcode = '23514';
  end;
  if position('/' in p_value) = 0 then
    v_inet := set_masklen(v_inet, case
      when family(v_inet) = 4 then 32
      when v_inet = '::1'::inet then 128
      else 64 end);
  end if;
  if (family(v_inet) = 4 and masklen(v_inet) < 24) or (family(v_inet) = 6 and masklen(v_inet) < 48) then
    raise exception 'That range is too wide to identify one shop' using errcode = '23514';
  end if;
  v_net := network(v_inet);
  update public.org_settings
     set trusted_networks = array(select distinct unnest(trusted_networks || v_net))
   where organization_id = p_org;
  return v_net;
end;
$$;

create or replace function public.untrust_network(p_org uuid, p_value cidr)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.has_min_role(p_org, 'admin') then
    raise exception 'Only an admin can change trusted networks' using errcode = '42501';
  end if;
  update public.org_settings set trusted_networks = array_remove(trusted_networks, p_value) where organization_id = p_org;
end;
$$;

revoke all on function public.trust_network(uuid, text) from public, anon;
revoke all on function public.untrust_network(uuid, cidr) from public, anon;
grant execute on function public.trust_network(uuid, text) to authenticated;
grant execute on function public.untrust_network(uuid, cidr) to authenticated;
