-- PLCC ONE How To (Dec 9, 2026): go-live time, episode number, featured flag, length.
alter table public.howto_videos add column if not exists available_at timestamptz;
alter table public.howto_videos add column if not exists episode integer;
alter table public.howto_videos add column if not exists featured boolean not null default false;
alter table public.howto_videos add column if not exists duration text;
