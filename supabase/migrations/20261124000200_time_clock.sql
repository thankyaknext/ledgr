-- =============================================================================
-- Time clock: sites (geofences), devices, time entries, clock RPC, review.
-- =============================================================================
-- Trust model
--   * The browser only submits raw readings. The decision is made here.
--   * Timestamps are now() from the database, never from the device.
--   * public.clock_punch is executable by service_role only. The Next.js server
--     action authenticates the user (getUser) and passes user id, IP and user
--     agent, so evidence fields cannot be forged by calling the API directly.
-- =============================================================================

create type public.time_entry_status as enum ('open', 'closed', 'needs_review', 'corrected');

create table public.sites (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 80),
  lat             double precision not null check (lat between -90 and 90),
  lng             double precision not null check (lng between -180 and 180),
  radius_m        numeric(8,1) not null check (radius_m between 10 and 5000),
  max_accuracy_m  numeric(7,1) check (max_accuracy_m between 5 and 5000), -- null => org default
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  created_by      uuid default auth.uid(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, id)
);

create table public.user_devices (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  device_hash     text not null,
  user_agent      text,
  first_seen_at   timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  unique (organization_id, user_id, device_hash)
);

create table public.time_entries (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  site_id         uuid,
  status          public.time_entry_status not null default 'open',
  clock_in_at     timestamptz not null default now(),
  clock_out_at    timestamptz,
  -- clock-in evidence
  in_lat          double precision,
  in_lng          double precision,
  in_accuracy_m   numeric(9,2),
  in_altitude     double precision,
  in_heading      double precision,
  in_distance_m   numeric(10,1),
  in_user_agent   text,
  in_device_hash  text,
  in_ip           inet,
  -- clock-out evidence
  out_site_id     uuid,
  out_lat         double precision,
  out_lng         double precision,
  out_accuracy_m  numeric(9,2),
  out_altitude    double precision,
  out_heading     double precision,
  out_distance_m  numeric(10,1),
  out_user_agent  text,
  out_device_hash text,
  out_ip          inet,
  flags           text[] not null default '{}',
  notes           text,
  reviewed_by     uuid,
  reviewed_at     timestamptz,
  review_note     text,
  corrected_by    uuid,
  corrected_at    timestamptz,
  correction_reason text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, id),
  foreign key (organization_id, site_id) references public.sites (organization_id, id),
  foreign key (organization_id, out_site_id) references public.sites (organization_id, id),
  check (clock_out_at is null or clock_out_at >= clock_in_at)
);
-- One open entry per user (per org).
create unique index time_entries_one_open on public.time_entries (organization_id, user_id) where clock_out_at is null;
create index time_entries_user_idx on public.time_entries (organization_id, user_id, clock_in_at desc);
create index time_entries_review_idx on public.time_entries (organization_id, status) where status = 'needs_review';

-- Every punch attempt, including rejections (rate limiting, idempotency, forensics).
create table public.clock_attempts (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  action          text not null check (action in ('in', 'out')),
  idempotency_key text not null,
  result          jsonb not null,
  ok              boolean not null,
  lat             double precision,
  lng             double precision,
  accuracy_m      numeric(9,2),
  ip              inet,
  created_at      timestamptz not null default now(),
  unique (organization_id, idempotency_key)
);
create index clock_attempts_user_idx on public.clock_attempts (user_id, created_at desc);

create trigger sites_touch before update on public.sites for each row execute function app.touch_updated_at();
create trigger sites_audit after update or delete on public.sites for each row execute function app.audit_row();
create trigger time_entries_touch before update on public.time_entries for each row execute function app.touch_updated_at();
create trigger time_entries_audit after update or delete on public.time_entries for each row execute function app.audit_row();

-- ---------------------------------------------------------------------------
-- Geometry
-- ---------------------------------------------------------------------------
-- Great-circle distance in metres (mean Earth radius 6 371 008.8 m).
create or replace function app.haversine_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision
language sql
immutable
parallel safe
set search_path = ''
as $$
  select 2 * 6371008.8 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ))
$$;

-- strict:  distance + accuracy <= radius  (whole uncertainty circle inside)
-- lenient: distance <= radius             (reported point inside)
create or replace function app.inside_fence(distance_m double precision, accuracy_m double precision, radius_m double precision, mode public.geofence_mode)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case mode
    when 'strict' then distance_m + accuracy_m <= radius_m
    else distance_m <= radius_m
  end
$$;

-- ---------------------------------------------------------------------------
-- Presence code (TOTP-style, optional second factor)
-- ---------------------------------------------------------------------------
create or replace function app.presence_code_for(p_org uuid, p_window bigint)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lpad(
    ((('x' || substr(encode(extensions.hmac(p_window::text, s.presence_secret, 'sha256'), 'hex'), 1, 8))::bit(32)::bigint) % 1000000)::text,
    6, '0')
  from public.org_secrets s
  where s.organization_id = p_org
$$;

-- Returns the current code + seconds remaining. Caller must be supervisor+.
create or replace function public.current_presence_code(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_period int;
  v_epoch bigint := floor(extract(epoch from now()));
begin
  if not app.has_min_role(p_org, 'supervisor') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select presence_code_period_s into v_period from public.org_settings where organization_id = p_org;
  return jsonb_build_object(
    'code', app.presence_code_for(p_org, v_epoch / v_period),
    'expires_in', v_period - (v_epoch % v_period),
    'period', v_period
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Stale entries: flag entries open longer than the org limit.
-- ---------------------------------------------------------------------------
create or replace function public.flag_stale_time_entries(p_org uuid default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  update public.time_entries t
     set status = 'needs_review',
         flags = array_append(t.flags, 'open_too_long')
    from public.org_settings s
   where s.organization_id = t.organization_id
     and (p_org is null or t.organization_id = p_org)
     and t.clock_out_at is null
     and t.clock_in_at < now() - make_interval(hours => s.open_entry_limit_hours)
     and not ('open_too_long' = any (t.flags));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- The punch. Service role only.
-- ---------------------------------------------------------------------------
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
    select st.id, st.name, st.radius_m::double precision as radius_m,
           coalesce(st.max_accuracy_m, s.max_accuracy_m)::double precision as max_acc,
           app.haversine_m(p_lat, p_lng, st.lat, st.lng) as distance_m
      into v_site
      from public.sites st
     where st.organization_id = p_org and st.active
     order by app.haversine_m(p_lat, p_lng, st.lat, st.lng)
     limit 1;

    if v_site.id is null then
      v_result := jsonb_build_object('ok', false, 'code', 'no_sites',
        'message', 'No work sites are set up yet. Ask an admin to add one.');
    else
      v_max_acc := v_site.max_acc;
      v_inside := app.inside_fence(v_site.distance_m, p_accuracy, v_site.radius_m, s.geofence_mode);
      if p_accuracy > v_max_acc then
        v_result := jsonb_build_object('ok', false, 'code', 'poor_accuracy',
          'message', format('Your location is too imprecise (about %s m). Step outside or near a window, wait a few seconds, and try again.', round(p_accuracy)),
          'accuracy_m', round(p_accuracy::numeric, 1), 'max_accuracy_m', v_max_acc,
          'site_name', v_site.name, 'distance_m', round(v_site.distance_m::numeric, 1));
      elsif not v_inside then
        v_result := jsonb_build_object('ok', false, 'code', 'outside',
          'message', case
            when v_site.distance_m > v_site.radius_m then
              format('You are about %s from %s. Move closer and try again.',
                     app.round_friendly(v_site.distance_m - v_site.radius_m), v_site.name)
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
        in_user_agent, in_device_hash, in_ip, flags)
      values (
        p_org, p_user_id, v_site.id,
        case when cardinality(v_flags) > 0 then 'needs_review' else 'open' end::public.time_entry_status,
        now(), p_lat, p_lng, p_accuracy, p_altitude, p_heading, v_site.distance_m,
        left(p_user_agent, 400), p_device_hash, p_ip, v_flags)
      returning id into v_entry_id;
    else
      update public.time_entries t set
        clock_out_at = now(),
        out_site_id = v_site.id,
        out_lat = p_lat, out_lng = p_lng, out_accuracy_m = p_accuracy,
        out_altitude = p_altitude, out_heading = p_heading, out_distance_m = v_site.distance_m,
        out_user_agent = left(p_user_agent, 400), out_device_hash = p_device_hash, out_ip = p_ip,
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
      'message', case p_action when 'in' then format('Clocked in at %s.', v_site.name)
                               else format('Clocked out at %s.', v_site.name) end,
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

-- "about 340 m" / "about 1.2 km"
create or replace function app.round_friendly(m double precision)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when m < 1000 then (greatest(10, round(m / 10) * 10))::int::text || ' m'
    else to_char(round((m / 1000)::numeric, 1), 'FM999990.0') || ' km'
  end
$$;

revoke all on function public.clock_punch(uuid, uuid, text, double precision, double precision, double precision, double precision, double precision, double precision, double precision, text, text, inet, text, text) from public, anon, authenticated;
grant execute on function public.clock_punch(uuid, uuid, text, double precision, double precision, double precision, double precision, double precision, double precision, double precision, text, text, inet, text, text) to service_role;
revoke all on function public.flag_stale_time_entries(uuid) from public, anon;
grant execute on function public.flag_stale_time_entries(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Review & correction (callable with the user's session; checks role itself)
-- ---------------------------------------------------------------------------
create or replace function public.review_time_entry(p_entry uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.time_entries;
begin
  select * into e from public.time_entries where id = p_entry for update;
  if e.id is null or not app.has_min_role(e.organization_id, 'supervisor') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  perform set_config('app.audit_reason', coalesce(p_note, 'Reviewed'), true);
  update public.time_entries
     set status = case when clock_out_at is null then 'open' else 'closed' end::public.time_entry_status,
         reviewed_by = auth.uid(), reviewed_at = now(), review_note = p_note
   where id = p_entry;
end;
$$;

create or replace function public.correct_time_entry(p_entry uuid, p_clock_in timestamptz, p_clock_out timestamptz, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.time_entries;
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'A reason is required for every correction' using errcode = '23514';
  end if;
  select * into e from public.time_entries where id = p_entry for update;
  if e.id is null or not app.has_min_role(e.organization_id, 'supervisor') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if e.user_id = auth.uid() and not app.has_min_role(e.organization_id, 'admin') then
    raise exception 'Ask another supervisor or an admin to correct your own time' using errcode = '42501';
  end if;
  if p_clock_out is not null and p_clock_out < p_clock_in then
    raise exception 'Clock-out must be after clock-in' using errcode = '23514';
  end if;
  if p_clock_in > now() or (p_clock_out is not null and p_clock_out > now()) then
    raise exception 'Times cannot be in the future' using errcode = '23514';
  end if;
  perform set_config('app.audit_reason', p_reason, true);
  update public.time_entries
     set clock_in_at = p_clock_in,
         clock_out_at = p_clock_out,
         status = 'corrected',
         corrected_by = auth.uid(), corrected_at = now(), correction_reason = p_reason
   where id = p_entry;
end;
$$;

-- Correction requests: operators ask, supervisors/admins approve or reject.
create type public.correction_status as enum ('pending', 'approved', 'rejected');
create table public.time_correction_requests (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  time_entry_id   uuid,
  requested_clock_in  timestamptz not null,
  requested_clock_out timestamptz,
  reason          text not null check (char_length(reason) between 3 and 500),
  status          public.correction_status not null default 'pending',
  decided_by      uuid,
  decided_at      timestamptz,
  decision_note   text,
  created_at      timestamptz not null default now(),
  foreign key (organization_id, time_entry_id) references public.time_entries (organization_id, id) on delete cascade,
  check (requested_clock_out is null or requested_clock_out >= requested_clock_in)
);

create or replace function public.decide_correction_request(p_request uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.time_correction_requests;
begin
  select * into r from public.time_correction_requests where id = p_request for update;
  if r.id is null or not app.has_min_role(r.organization_id, 'supervisor') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if r.status <> 'pending' then
    raise exception 'This request was already decided' using errcode = 'P0001';
  end if;
  if r.user_id = auth.uid() and not app.has_min_role(r.organization_id, 'admin') then
    raise exception 'You cannot approve your own request' using errcode = '42501';
  end if;
  if p_approve then
    if r.time_entry_id is not null then
      perform public.correct_time_entry(r.time_entry_id, r.requested_clock_in, r.requested_clock_out,
        'Approved request: ' || r.reason);
    else
      if r.requested_clock_out is null then
        raise exception 'A missed-punch request needs both times' using errcode = '23514';
      end if;
      perform set_config('app.audit_reason', 'Approved missed punch: ' || r.reason, true);
      insert into public.time_entries (organization_id, user_id, status, clock_in_at, clock_out_at,
                                       corrected_by, corrected_at, correction_reason, flags)
      values (r.organization_id, r.user_id, 'corrected', r.requested_clock_in, r.requested_clock_out,
              auth.uid(), now(), 'Approved missed punch: ' || r.reason, array['manual_entry']);
    end if;
  end if;
  update public.time_correction_requests
     set status = case when p_approve then 'approved' else 'rejected' end::public.correction_status,
         decided_by = auth.uid(), decided_at = now(), decision_note = p_note
   where id = p_request;
end;
$$;

revoke all on function public.review_time_entry(uuid, text) from public, anon;
revoke all on function public.correct_time_entry(uuid, timestamptz, timestamptz, text) from public, anon;
revoke all on function public.decide_correction_request(uuid, boolean, text) from public, anon;
revoke all on function public.current_presence_code(uuid) from public, anon;
grant execute on function public.review_time_entry(uuid, text) to authenticated;
grant execute on function public.correct_time_entry(uuid, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.decide_correction_request(uuid, boolean, text) to authenticated;
grant execute on function public.current_presence_code(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.sites                    enable row level security;
alter table public.user_devices             enable row level security;
alter table public.time_entries             enable row level security;
alter table public.clock_attempts           enable row level security;
alter table public.time_correction_requests enable row level security;

create policy sites_select on public.sites for select to authenticated
  using (app.is_member(organization_id));
create policy sites_write on public.sites for all to authenticated
  using (app.has_min_role(organization_id, 'admin')) with check (app.has_min_role(organization_id, 'admin'));

create policy user_devices_select on public.user_devices for select to authenticated
  using (app.is_member(organization_id) and (user_id = auth.uid() or app.has_min_role(organization_id, 'supervisor')));

-- Time entries: read own, supervisors read all. No direct writes (RPCs only).
create policy time_entries_select on public.time_entries for select to authenticated
  using (app.is_member(organization_id) and (user_id = auth.uid() or app.has_min_role(organization_id, 'supervisor')));

create policy clock_attempts_select on public.clock_attempts for select to authenticated
  using (app.is_member(organization_id) and (user_id = auth.uid() or app.has_min_role(organization_id, 'supervisor')));

create policy tcr_select on public.time_correction_requests for select to authenticated
  using (app.is_member(organization_id) and (user_id = auth.uid() or app.has_min_role(organization_id, 'supervisor')));
create policy tcr_insert on public.time_correction_requests for insert to authenticated
  with check (app.is_member(organization_id) and user_id = auth.uid() and status = 'pending'
              and decided_by is null);
