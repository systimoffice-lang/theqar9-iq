-- شغّل هذا الملف مرة واحدة في Supabase SQL Editor.
-- سياسة RLS: يستطيع الزائر إرسال الطلب، ولا يستطيع قراءة الطلبات إلا مستخدم موثق.
create extension if not exists pgcrypto;

create table if not exists public.portal_requests (
  id uuid primary key default gen_random_uuid(),
  request_code text unique not null,
  full_name text not null,
  phone text not null,
  national_id text,
  service_type text not null,
  details text,
  status text not null default 'قيد المراجعة',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.portal_requests enable row level security;
drop policy if exists "public can submit requests" on public.portal_requests;
create policy "public can submit requests" on public.portal_requests for insert to anon, authenticated with check (true);
drop policy if exists "authenticated admins can read requests" on public.portal_requests;
create policy "authenticated admins can read requests" on public.portal_requests for select to authenticated using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
drop policy if exists "authenticated admins can update requests" on public.portal_requests;
create policy "authenticated admins can update requests" on public.portal_requests for update to authenticated using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin') with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create table if not exists public.portal_news (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  image_url text,
  publish_date date not null default current_date,
  show_in_ticker boolean not null default false,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.portal_news enable row level security;
drop policy if exists "public can read published news" on public.portal_news;
create policy "public can read published news" on public.portal_news for select to anon, authenticated using (is_published = true);
drop policy if exists "authenticated admins manage news" on public.portal_news;
create policy "authenticated admins manage news" on public.portal_news for all to authenticated using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin') with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create table if not exists public.portal_sections (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  items jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  is_visible boolean not null default true
);
alter table public.portal_sections enable row level security;
drop policy if exists "public can read visible sections" on public.portal_sections;
create policy "public can read visible sections" on public.portal_sections for select to anon, authenticated using (is_visible = true);
drop policy if exists "authenticated admins manage sections" on public.portal_sections;
create policy "authenticated admins manage sections" on public.portal_sections for all to authenticated using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin') with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
