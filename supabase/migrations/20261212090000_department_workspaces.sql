-- Dec 12 2026: Department Workspaces — each department's own banner, tabs and cards.
-- Additive only: three new tables and one storage bucket. No existing table, column or row changes.
-- Rules for the JSON live in api/_utils/departments/workspace.ts. Like every department table,
-- these are server-only (the API checks rights on every read and write).

-- One row per department: the published workspace everyone sees and a draft only customizers see.
-- A department without a row shows its automatic default workspace.
create table if not exists public.department_workspaces (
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

-- Every published version, so a workspace can be restored.
create table if not exists public.department_workspace_revisions (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  version integer not null,
  config jsonb not null check (jsonb_typeof(config) = 'object' and pg_column_size(config) < 200000),
  note text check (note is null or char_length(note) <= 120),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists department_workspace_revisions_dept_idx
  on public.department_workspace_revisions (department_id, created_at desc);

-- Saved layouts any department can start from. Templates never hold members, money,
-- prayer requests or permissions (the API strips them before saving).
create table if not exists public.department_workspace_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  description text check (description is null or char_length(description) <= 200),
  config jsonb not null check (jsonb_typeof(config) = 'object' and pg_column_size(config) < 200000),
  source_department_id uuid references public.departments(id) on delete set null,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists department_workspace_templates_created_idx
  on public.department_workspace_templates (created_at desc);

alter table public.department_workspaces enable row level security;
alter table public.department_workspace_revisions enable row level security;
alter table public.department_workspace_templates enable row level security;
revoke all on public.department_workspaces, public.department_workspace_revisions, public.department_workspace_templates from anon, authenticated;

-- Uploaded banners (WebP, resized by the server). Files sit in a folder named after the department.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('department-banners', 'department-banners', true, 2097152, array['image/webp'])
on conflict (id) do nothing;
