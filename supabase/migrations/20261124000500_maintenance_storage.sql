-- =============================================================================
-- Maintenance (minimal v1) + storage bucket for photos.
-- =============================================================================

create type public.maintenance_type as enum ('scheduled', 'repair', 'inspection', 'lubrication');

create table public.maintenance_logs (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  machine_id      uuid not null,
  performed_on    date not null default current_date,
  type            public.maintenance_type not null,
  description     text not null check (char_length(description) between 1 and 2000),
  technician_id   uuid not null default auth.uid() references public.profiles (id),
  downtime_minutes int not null default 0 check (downtime_minutes between 0 and 100000),
  photo_path      text,
  idempotency_key text,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  unique (organization_id, id),
  unique (organization_id, idempotency_key),
  foreign key (organization_id, machine_id) references public.machines (organization_id, id),
  check (photo_path is null or photo_path like organization_id::text || '/%')
);
create index maintenance_logs_machine_idx on public.maintenance_logs (organization_id, machine_id, performed_on desc) where deleted_at is null;

create trigger maintenance_logs_touch before update on public.maintenance_logs for each row execute function app.touch_updated_at();
create trigger maintenance_logs_audit after update or delete on public.maintenance_logs for each row execute function app.audit_row();

alter table public.maintenance_logs enable row level security;
create policy maintenance_logs_select on public.maintenance_logs for select to authenticated using (app.is_member(organization_id));
create policy maintenance_logs_insert on public.maintenance_logs for insert to authenticated
  with check (app.in_department(organization_id, 'maintenance') and technician_id = auth.uid());
create policy maintenance_logs_update on public.maintenance_logs for update to authenticated
  using (app.can_edit_log(organization_id, 'maintenance', technician_id))
  with check (app.can_edit_log(organization_id, 'maintenance', technician_id));

-- ---------------------------------------------------------------------------
-- Storage: private bucket, first path segment is the organization id.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop-photos', 'shop-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create or replace function app.storage_org(name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when split_part(name, '/', 1) ~ '^[0-9a-f-]{36}$' then split_part(name, '/', 1)::uuid end
$$;

create policy shop_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'shop-photos' and app.is_member(app.storage_org(name)));
create policy shop_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'shop-photos' and app.is_member(app.storage_org(name)));
create policy shop_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'shop-photos' and owner_id = auth.uid()::text and app.is_member(app.storage_org(name)));
