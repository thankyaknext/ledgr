-- =============================================================================
-- ShopLedger core: tenancy, membership, roles, helpers, audit trail
-- =============================================================================
-- Every business table carries organization_id. Isolation is enforced by RLS
-- policies that call SECURITY DEFINER helpers in the private `app` schema.
-- Helpers read `memberships` on every call, so revoking a membership takes
-- effect on the very next query (no waiting for JWT expiry).
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists app;
grant usage on schema app to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('operator', 'supervisor', 'admin', 'owner');
create type public.unit_system as enum ('imperial', 'metric');
create type public.length_unit as enum ('in', 'mm');
create type public.geofence_mode as enum ('strict', 'lenient');

-- ---------------------------------------------------------------------------
-- Generic trigger helpers
-- ---------------------------------------------------------------------------
create or replace function app.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Organizations
-- ---------------------------------------------------------------------------
create table public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 120),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  created_at  timestamptz not null default now()
);

-- One row per auth user.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text not null default '',
  privacy_ack_at timestamptz,
  last_org_id uuid references public.organizations (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.memberships (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  role            public.app_role not null default 'operator',
  active          boolean not null default true,
  invited_at      timestamptz,
  created_at      timestamptz not null default now(),
  created_by      uuid,
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, user_id),
  unique (organization_id, id)
);
create index memberships_user_idx on public.memberships (user_id) where active;

-- Departments are data, so new department modules need no core schema change.
create table public.departments (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  key             text not null check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  name            text not null,
  enabled         boolean not null default true,
  sort_order      int not null default 0,
  primary key (organization_id, key)
);

create table public.membership_departments (
  organization_id uuid not null,
  membership_id   uuid not null,
  department      text not null,
  primary key (membership_id, department),
  foreign key (organization_id, membership_id) references public.memberships (organization_id, id) on delete cascade,
  foreign key (organization_id, department) references public.departments (organization_id, key) on delete cascade
);

create table public.org_settings (
  organization_id          uuid primary key references public.organizations (id) on delete cascade,
  timezone                 text not null default 'America/Edmonton',
  week_starts_on           int not null default 1 check (week_starts_on between 0 and 6),
  unit_system              public.unit_system not null default 'imperial',
  default_length_unit      public.length_unit not null default 'in',
  geofence_mode            public.geofence_mode not null default 'strict',
  max_accuracy_m           numeric(7,1) not null default 100 check (max_accuracy_m between 5 and 5000),
  open_entry_limit_hours   int not null default 16 check (open_entry_limit_hours between 1 and 72),
  presence_code_enabled    boolean not null default false,
  presence_code_period_s   int not null default 30 check (presence_code_period_s between 15 and 120),
  inspection_warn_fraction numeric(4,3) not null default 0.100 check (inspection_warn_fraction between 0 and 0.5),
  updated_at               timestamptz not null default now(),
  updated_by               uuid
);

-- Secrets: no RLS policies at all => readable only by service_role / definer fns.
create table public.org_secrets (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  presence_secret text not null default encode(extensions.gen_random_bytes(32), 'hex')
);

-- ---------------------------------------------------------------------------
-- Access helpers (SECURITY DEFINER, STABLE, fixed search_path)
-- ---------------------------------------------------------------------------
create or replace function app.role_rank(r public.app_role)
returns int
language sql
immutable
set search_path = ''
as $$
  select case r when 'operator' then 1 when 'supervisor' then 2 when 'admin' then 3 when 'owner' then 4 end
$$;

create or replace function app.current_role_in(org uuid)
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.memberships m
  where m.organization_id = org
    and m.user_id = auth.uid()
    and m.active
$$;

create or replace function app.is_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = org and m.user_id = auth.uid() and m.active
  )
$$;

create or replace function app.has_min_role(org uuid, min_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(app.role_rank(app.current_role_in(org)) >= app.role_rank(min_role), false)
$$;

-- Admins/owners belong to every department implicitly.
create or replace function app.in_department(org uuid, dept text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.has_min_role(org, 'admin')
      or exists (
        select 1
        from public.memberships m
        join public.membership_departments md on md.membership_id = m.id
        where m.organization_id = org and m.user_id = auth.uid() and m.active
          and md.department = dept
      )
$$;

-- Operator owns the row, or a supervisor+ in that department.
create or replace function app.can_edit_log(org uuid, dept text, owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_member(org) and (
       (owner_id = auth.uid())
    or (app.has_min_role(org, 'supervisor') and app.in_department(org, dept))
  )
$$;

-- Two users share at least one active organization.
create or replace function app.shares_org(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships a
    join public.memberships b on a.organization_id = b.organization_id
    where a.user_id = auth.uid() and a.active and b.user_id = other
  )
$$;

grant execute on all functions in schema app to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Audit trail
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id              bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  table_name      text not null,
  row_id          uuid not null,
  action          text not null check (action in ('INSERT', 'UPDATE', 'DELETE', 'SOFT_DELETE')),
  actor_id        uuid,
  reason          text,
  old_data        jsonb,
  new_data        jsonb,
  changed_fields  text[],
  created_at      timestamptz not null default now()
);
create index audit_log_row_idx on public.audit_log (organization_id, table_name, row_id, created_at desc);

-- Records UPDATE / DELETE (and soft deletes). A reason may be supplied per
-- transaction with: select set_config('app.audit_reason', '...', true);
create or replace function app.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('UPDATE', 'INSERT') then to_jsonb(new) end;
  v_action text := tg_op;
  v_fields text[];
begin
  if tg_op = 'UPDATE' then
    select array_agg(k) into v_fields
    from jsonb_object_keys(v_new) k
    where k not in ('updated_at', 'updated_by')
      and (v_old -> k) is distinct from (v_new -> k);
    if v_fields is null then
      return new; -- nothing meaningful changed
    end if;
    if (v_old ? 'deleted_at') and (v_old ->> 'deleted_at') is null and (v_new ->> 'deleted_at') is not null then
      v_action := 'SOFT_DELETE';
    end if;
  end if;

  -- Whole-organization deletes cascade; there is nothing left to audit against.
  if tg_op = 'DELETE' and not exists (
    select 1 from public.organizations o where o.id = (v_old ->> 'organization_id')::uuid
  ) then
    return old;
  end if;

  insert into public.audit_log (organization_id, table_name, row_id, action, actor_id, reason, old_data, new_data, changed_fields)
  values (
    coalesce((v_new ->> 'organization_id')::uuid, (v_old ->> 'organization_id')::uuid),
    tg_table_name,
    coalesce((v_new ->> 'id')::uuid, (v_old ->> 'id')::uuid, (v_new ->> 'log_id')::uuid, (v_old ->> 'log_id')::uuid),
    v_action,
    coalesce(auth.uid(), nullif(current_setting('app.actor_id', true), '')::uuid),
    nullif(current_setting('app.audit_reason', true), ''),
    v_old,
    v_new,
    v_fields
  );
  return coalesce(new, old);
end;
$$;

-- ---------------------------------------------------------------------------
-- Profile bootstrap on auth signup / invite
-- ---------------------------------------------------------------------------
create or replace function app.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.handle_new_user();

-- Guard: only owners may create/promote owners; nobody demotes the last owner.
create or replace function app.guard_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return coalesce(new, old); -- service role / migrations
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.role = 'owner'
     and (tg_op = 'INSERT' or old.role <> 'owner')
     and not app.has_min_role(new.organization_id, 'owner') then
    raise exception 'Only an owner can grant the owner role' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.role = 'owner' and not app.has_min_role(old.organization_id, 'owner') then
    raise exception 'Only an owner can change another owner' using errcode = '42501';
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner' or not new.active)
     and not exists (
       select 1 from public.memberships m
       where m.organization_id = old.organization_id and m.role = 'owner' and m.active and m.id <> old.id
     ) then
    raise exception 'An organization must keep at least one active owner' using errcode = '23514';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger memberships_guard before insert or update or delete on public.memberships
  for each row execute function app.guard_membership();
create trigger memberships_touch before update on public.memberships
  for each row execute function app.touch_updated_at();
create trigger memberships_audit after update or delete on public.memberships
  for each row execute function app.audit_row();
create trigger org_settings_touch before update on public.org_settings
  for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.organizations          enable row level security;
alter table public.profiles               enable row level security;
alter table public.memberships            enable row level security;
alter table public.departments            enable row level security;
alter table public.membership_departments enable row level security;
alter table public.org_settings           enable row level security;
alter table public.org_secrets            enable row level security;
alter table public.audit_log              enable row level security;

create policy organizations_select on public.organizations for select to authenticated
  using (app.is_member(id));
create policy organizations_update on public.organizations for update to authenticated
  using (app.has_min_role(id, 'owner')) with check (app.has_min_role(id, 'owner'));

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or app.shares_org(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy memberships_select on public.memberships for select to authenticated
  using (user_id = auth.uid() or app.is_member(organization_id));
create policy memberships_insert on public.memberships for insert to authenticated
  with check (app.has_min_role(organization_id, 'admin'));
create policy memberships_update on public.memberships for update to authenticated
  using (app.has_min_role(organization_id, 'admin')) with check (app.has_min_role(organization_id, 'admin'));
create policy memberships_delete on public.memberships for delete to authenticated
  using (app.has_min_role(organization_id, 'admin'));

create policy departments_select on public.departments for select to authenticated
  using (app.is_member(organization_id));
create policy departments_write on public.departments for all to authenticated
  using (app.has_min_role(organization_id, 'admin')) with check (app.has_min_role(organization_id, 'admin'));

create policy membership_departments_select on public.membership_departments for select to authenticated
  using (app.is_member(organization_id));
create policy membership_departments_write on public.membership_departments for all to authenticated
  using (app.has_min_role(organization_id, 'admin')) with check (app.has_min_role(organization_id, 'admin'));

create policy org_settings_select on public.org_settings for select to authenticated
  using (app.is_member(organization_id));
create policy org_settings_update on public.org_settings for update to authenticated
  using (app.has_min_role(organization_id, 'admin')) with check (app.has_min_role(organization_id, 'admin'));

create policy audit_log_select on public.audit_log for select to authenticated
  using (app.has_min_role(organization_id, 'supervisor'));

-- ---------------------------------------------------------------------------
-- First-run bootstrap (service role only): creates org + owner membership.
-- ---------------------------------------------------------------------------
create or replace function public.bootstrap_organization(p_user_id uuid, p_org_name text, p_slug text, p_full_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  perform pg_advisory_xact_lock(hashtext('shopledger.bootstrap'));
  if exists (select 1 from public.organizations) then
    raise exception 'Setup has already been completed' using errcode = 'P0001';
  end if;
  insert into public.organizations (name, slug) values (p_org_name, p_slug) returning id into v_org;
  update public.profiles set full_name = p_full_name, last_org_id = v_org where id = p_user_id;
  insert into public.memberships (organization_id, user_id, role) values (v_org, p_user_id, 'owner');
  perform app.init_organization(v_org);
  return v_org;
end;
$$;

-- Default rows for a new organization (used by bootstrap and future signup).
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
    (p_org, 'cutter', 'Cutter', 10),
    (p_org, 'turning', 'Turning', 20),
    (p_org, 'milling', 'Milling', 30),
    (p_org, 'maintenance', 'Maintenance', 40)
  on conflict do nothing;
end;
$$;

revoke all on function public.bootstrap_organization(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.bootstrap_organization(uuid, text, text, text) to service_role;
revoke all on function app.init_organization(uuid) from public, anon, authenticated;

create or replace function public.init_organization_defaults(p_org uuid)
returns void
language sql
security definer
set search_path = ''
as $$ select app.init_organization(p_org) $$;
revoke all on function public.init_organization_defaults(uuid) from public, anon, authenticated;
grant execute on function public.init_organization_defaults(uuid) to service_role;
