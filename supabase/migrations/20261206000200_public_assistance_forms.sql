-- Public assistance service categories for the portal.
-- Keep historical form records, but disable the old membership-oriented templates.
update public.portal_forms
set is_active = false, updated_at = now()
where slug in ('lover', 'member');

insert into public.portal_forms (slug, title, description, is_active, sort_order)
values
  ('medical-assistance', 'طلب مساعدة طبية', 'استقبال طلبات الدعم للعلاج والعمليات الجراحية.', true, 10),
  ('humanitarian-assistance', 'طلب مساعدة إنسانية', 'استقبال طلبات المساعدة للحالات الإنسانية والمعيشية.', true, 20),
  ('livelihood-support', 'طلب إعانة معيشية', 'استقبال طلبات الإعانة والدعم المعيشي.', true, 30),
  ('review', 'طلبات المراجعة', 'تقديم ومتابعة طلبات المراجعة العامة.', true, 40)
on conflict (slug) do update
set title = excluded.title,
    description = excluded.description,
    is_active = excluded.is_active,
    sort_order = excluded.sort_order,
    updated_at = now();
