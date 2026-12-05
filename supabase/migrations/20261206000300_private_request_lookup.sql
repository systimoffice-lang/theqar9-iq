-- Public, privacy-preserving request lookup: requires BOTH the request code and registered phone.
-- Returns only tracking fields; never exposes applicant name, phone, notes, or medical details.
create or replace function public.lookup_portal_request(
  p_request_code text,
  p_phone text
)
returns table (
  request_code text,
  service_type text,
  status text,
  created_at timestamptz
)
language sql
security definer
set search_path = public
stable
as $$
  select r.request_code, r.service_type, r.status, r.created_at
  from public.portal_requests r
  where r.request_code = trim(p_request_code)
    and r.phone = trim(p_phone)
  limit 1;
$$;

revoke all on function public.lookup_portal_request(text, text) from public;
grant execute on function public.lookup_portal_request(text, text) to anon, authenticated;
