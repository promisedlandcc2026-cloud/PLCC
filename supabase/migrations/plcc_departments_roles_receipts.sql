-- PLCC Core Departments — roles & rights per department, custom roles, receipts (Dec 4 2026).
-- Additive only: nothing existing is changed or removed. Safe to run more than once.

-- 1. Rights per role for ONE department (on top of the church-wide defaults).
create table if not exists public.department_role_overrides (
  department_id uuid not null references public.departments(id) on delete cascade,
  dept_role text not null check (dept_role in ('ASSISTANT_HEAD', 'SECRETARY', 'TREASURER', 'MEMBER')),
  permission text not null check (char_length(permission) <= 40),
  allowed boolean not null,
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (department_id, dept_role, permission)
);

-- 2. Roles a department adds itself (e.g. "Coordinator"), each with its own rights.
create table if not exists public.department_custom_roles (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  label text not null check (char_length(label) between 2 and 40),
  permissions text[] not null default '{}',
  sort int not null default 0,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists department_custom_roles_label_uniq on public.department_custom_roles (department_id, lower(label));

-- A member keeps their normal role and can also hold one custom role.
alter table public.department_members
  add column if not exists custom_role_id uuid references public.department_custom_roles(id) on delete set null;

-- 3. Receipts on requisitions.
alter table public.department_requisitions
  add column if not exists receipt_path text,
  add column if not exists receipt_name text check (receipt_name is null or char_length(receipt_name) <= 80),
  add column if not exists receipt_uploaded_by uuid references public.users(id) on delete set null,
  add column if not exists receipt_uploaded_at timestamptz;

-- Private storage for receipts (opened only through short-lived links from the server).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('department-receipts', 'department-receipts', false, 3145728, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- The apps reach these tables only through the server (service role), like the other department tables.
alter table public.department_role_overrides enable row level security;
alter table public.department_custom_roles enable row level security;
