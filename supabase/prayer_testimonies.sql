-- Prayer testimonies (Dec 2026).
-- A member marks their own prayer request answered and can write a testimony.
-- If they choose to share it, a Pastor or Super Admin approves it before it shows in Tribes.
-- Testimonies live in their own table that only the server can read, so the public
-- Prayer Wall (which reads prayer_requests directly) never sees an unshared testimony.
-- Safe to run more than once.

-- Prayer Watch columns (may already exist).
alter table public.prayer_requests add column if not exists answered_at timestamptz;
alter table public.prayer_requests add column if not exists answered_by uuid;

create table if not exists public.prayer_testimonies (
  request_id uuid primary key references public.prayer_requests(id) on delete cascade,
  user_id uuid not null,
  testimony text not null check (char_length(testimony) between 1 and 1000),
  share boolean not null default false,
  status text check (status is null or status in ('pending', 'approved', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_by uuid,
  reviewed_at timestamptz
);
create index if not exists prayer_testimonies_status_idx on public.prayer_testimonies (status, updated_at desc);
create index if not exists prayer_testimonies_user_idx on public.prayer_testimonies (user_id);

alter table public.prayer_testimonies enable row level security;
revoke all on public.prayer_testimonies from anon, authenticated;
