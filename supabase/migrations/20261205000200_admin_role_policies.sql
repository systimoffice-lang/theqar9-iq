-- ترقية صلاحيات الإدارة: لا تمنح الإدارة إلا للحسابات التي تحمل app_metadata.role = 'admin'.
drop policy if exists "authenticated admins can read requests" on public.portal_requests;
create policy "authenticated admins can read requests" on public.portal_requests
  for select to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "authenticated admins can update requests" on public.portal_requests;
create policy "authenticated admins can update requests" on public.portal_requests
  for update to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "authenticated admins manage news" on public.portal_news;
create policy "authenticated admins manage news" on public.portal_news
  for all to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "authenticated admins manage sections" on public.portal_sections;
create policy "authenticated admins manage sections" on public.portal_sections
  for all to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
