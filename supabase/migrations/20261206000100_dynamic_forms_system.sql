-- Dynamic public service forms and administrative request tracking.
-- Safe additive migration: preserves existing portal_requests data and policies.
create extension if not exists pgcrypto;

create table if not exists public.portal_forms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.portal_form_fields (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.portal_forms(id) on delete cascade,
  field_key text not null,
  label text not null,
  field_type text not null default 'text'
    check (field_type in ('text','textarea','number','date','select','checkbox','email','tel')),
  is_required boolean not null default false,
  options jsonb not null default '[]'::jsonb
    check (jsonb_typeof(options) = 'array'),
  placeholder text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (form_id, field_key)
);

-- Integration settings are deliberately isolated from public-readable form definitions.
-- Use a server-side proxy/worker for authenticated webhook delivery; never put secrets in the browser.
create table if not exists public.portal_form_integrations (
  form_id uuid primary key references public.portal_forms(id) on delete cascade,
  google_sheet_url text,
  webhook_url text,
  is_enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  check (google_sheet_url is null or google_sheet_url ~ '^https://'),
  check (webhook_url is null or webhook_url ~ '^https://')
);

alter table public.portal_requests
  add column if not exists form_id uuid references public.portal_forms(id) on delete set null,
  add column if not exists form_data jsonb not null default '{}'::jsonb,
  add column if not exists applicant_consent boolean not null default false,
  add column if not exists consent_at timestamptz;

create table if not exists public.portal_request_activity (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.portal_requests(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('request_created','status_changed','admin_note')),
  old_status text,
  new_status text,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists portal_forms_active_sort_idx
  on public.portal_forms (is_active, sort_order);
create index if not exists portal_form_fields_form_sort_idx
  on public.portal_form_fields (form_id, is_active, sort_order);
create index if not exists portal_requests_form_created_idx
  on public.portal_requests (form_id, created_at desc);
create index if not exists portal_request_activity_request_created_idx
  on public.portal_request_activity (request_id, created_at desc);

alter table public.portal_forms enable row level security;
alter table public.portal_form_fields enable row level security;
alter table public.portal_form_integrations enable row level security;
alter table public.portal_request_activity enable row level security;

drop policy if exists "public can read active portal forms" on public.portal_forms;
create policy "public can read active portal forms"
  on public.portal_forms for select to anon, authenticated
  using (is_active = true);

drop policy if exists "admins manage portal forms" on public.portal_forms;
create policy "admins manage portal forms"
  on public.portal_forms for all to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "public can read active form fields" on public.portal_form_fields;
create policy "public can read active form fields"
  on public.portal_form_fields for select to anon, authenticated
  using (
    is_active = true and exists (
      select 1 from public.portal_forms f
      where f.id = form_id and f.is_active = true
    )
  );

drop policy if exists "admins manage form fields" on public.portal_form_fields;
create policy "admins manage form fields"
  on public.portal_form_fields for all to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "admins manage form integrations" on public.portal_form_integrations;
create policy "admins manage form integrations"
  on public.portal_form_integrations for all to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "admins read request activity" on public.portal_request_activity;
create policy "admins read request activity"
  on public.portal_request_activity for select to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create or replace function public.log_portal_request_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.portal_request_activity
      (request_id, actor_user_id, action, new_status)
    values
      (new.id, auth.uid(), 'request_created', new.status);
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.portal_request_activity
      (request_id, actor_user_id, action, old_status, new_status)
    values
      (new.id, auth.uid(), 'status_changed', old.status, new.status);
  end if;
  return new;
end;
$$;

drop trigger if exists portal_request_activity_after_insert on public.portal_requests;
create trigger portal_request_activity_after_insert
  after insert on public.portal_requests
  for each row execute function public.log_portal_request_activity();

drop trigger if exists portal_request_activity_after_status_update on public.portal_requests;
create trigger portal_request_activity_after_status_update
  after update of status on public.portal_requests
  for each row execute function public.log_portal_request_activity();

-- Seed the current service categories as editable form definitions.
insert into public.portal_forms (slug, title, description, sort_order)
values
  ('lover', 'استمارة المحبين', 'استمارة استقبال طلبات التواصل والخدمات.', 10),
  ('member', 'استمارة الأعضاء', 'استمارة استقبال طلبات الخدمات ذات الصلة.', 20),
  ('review', 'طلبات المراجعة', 'تقديم ومتابعة طلبات المراجعة.', 30)
on conflict (slug) do nothing;
