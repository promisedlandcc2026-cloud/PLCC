-- Dec 12 2026: Ministry Discovery page — what members who have not joined a department see.
-- Additive only: one new table. Pictures use the existing department-banners bucket.
-- Rules for the JSON live in api/_utils/departments/discovery.ts. Server-only like every
-- department table (the API checks rights on every read and write).
create table if not exists public.department_discovery (
  department_id uuid primary key references public.departments(id) on delete cascade,
  published jsonb,
  published_version integer not null default 0 check (published_version >= 0),
  published_at timestamptz,
  published_by uuid references public.users(id) on delete set null,
  draft jsonb,
  draft_version integer not null default 0 check (draft_version >= 0),
  draft_updated_at timestamptz,
  draft_updated_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (published is null or jsonb_typeof(published) = 'object'),
  check (draft is null or jsonb_typeof(draft) = 'object'),
  check (pg_column_size(published) < 200000 and pg_column_size(draft) < 200000)
);
alter table public.department_discovery enable row level security;
revoke all on public.department_discovery from anon, authenticated;
