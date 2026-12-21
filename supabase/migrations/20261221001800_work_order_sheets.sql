-- =============================================================================
-- Work-order sheets: the customer's drawing (emailed PDF), uploaded per work
-- order. The app prints it with CSR's header filled in (QTY, WO#, PO#,
-- material grade/size, heat #) and the traveler QR in the header gap.
-- The uploaded file is never changed; the header is added each time it's printed.
-- Also: PO number on work orders, material size on parts.
-- Only adds things; existing data is untouched.
-- =============================================================================

alter table public.work_orders
  add column po_number text check (po_number is null or char_length(po_number) <= 60);

alter table public.parts
  add column material_size text check (material_size is null or char_length(material_size) <= 80);

create table public.work_order_sheets (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  work_order_id   uuid not null,
  storage_path    text not null,
  file_name       text not null check (char_length(file_name) between 1 and 200),
  size_bytes      int not null check (size_bytes between 1 and 26214400),
  page_count      int not null check (page_count between 1 and 200),
  -- Where the header + QR go: 'margin' = in the blank top margin (drawing
  -- untouched, full size); 'strip' = a band added above the drawing.
  header_mode     text not null default 'margin' check (header_mode in ('margin', 'strip')),
  uploaded_by     uuid not null default auth.uid() references public.profiles (id),
  created_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  deleted_by      uuid references public.profiles (id),
  unique (organization_id, id),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id) on delete cascade,
  check (storage_path like organization_id::text || '/work-orders/%')
);
create index work_order_sheets_wo_idx on public.work_order_sheets (organization_id, work_order_id) where deleted_at is null;

alter table public.work_order_sheets enable row level security;
create policy work_order_sheets_select on public.work_order_sheets for select to authenticated
  using (app.is_member(organization_id));
create policy work_order_sheets_insert on public.work_order_sheets for insert to authenticated
  with check (app.has_min_role(organization_id, 'supervisor') and uploaded_by = auth.uid() and deleted_at is null);
-- Supervisors can switch header placement or remove (soft delete) a sheet; the file is kept.
create policy work_order_sheets_update on public.work_order_sheets for update to authenticated
  using (app.has_min_role(organization_id, 'supervisor'))
  with check (app.has_min_role(organization_id, 'supervisor'));
revoke delete on public.work_order_sheets from authenticated, anon;

-- Only header_mode and the soft delete may change; a removed sheet stays removed.
create or replace function app.work_order_sheets_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.organization_id, new.work_order_id, new.storage_path, new.file_name, new.size_bytes, new.page_count, new.uploaded_by, new.created_at)
     is distinct from (old.organization_id, old.work_order_id, old.storage_path, old.file_name, old.size_bytes, old.page_count, old.uploaded_by, old.created_at)
     or old.deleted_at is not null then
    raise exception 'An uploaded sheet can''t be changed. Upload a new one instead.' using errcode = '42501';
  end if;
  if new.deleted_at is not null then
    new.deleted_by := auth.uid();
  else
    new.deleted_by := null;
  end if;
  return new;
end;
$$;
create trigger work_order_sheets_guard before update on public.work_order_sheets
  for each row execute function app.work_order_sheets_guard();

-- Private bucket, PDFs only, first folder = company id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('work-order-sheets', 'work-order-sheets', false, 26214400, array['application/pdf'])
on conflict (id) do nothing;

create policy work_order_sheets_files_select on storage.objects for select to authenticated
  using (bucket_id = 'work-order-sheets' and app.is_member(app.storage_org(name)));
create policy work_order_sheets_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'work-order-sheets' and app.has_min_role(app.storage_org(name), 'supervisor'));
-- No update or delete policy: uploaded originals are kept.
