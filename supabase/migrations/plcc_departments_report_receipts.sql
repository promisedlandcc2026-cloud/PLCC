-- Dec 4 2026: receipts & attachments on department reports (up to 5 per report).
-- Files go in the existing private bucket "department-receipts" (from plcc_departments_roles_receipts.sql).
alter table public.department_reports
  add column if not exists attachments jsonb not null default '[]'::jsonb;
