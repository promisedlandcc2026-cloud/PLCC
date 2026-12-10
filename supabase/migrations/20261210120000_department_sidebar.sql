-- Dec 10 2026: each department arranges its own Overview sidebar (widgets, order, who sees each).
-- null = not customised yet; the app shows a starter layout based on the department's name.
alter table public.departments add column if not exists sidebar jsonb;

comment on column public.departments.sidebar is
  'Overview sidebar layout: JSON array of widgets {id, type, title, visibility, hidden, text, reference, links}. Validated by api/_utils/departments/sidebar.ts.';
