-- Sermon Library (Dec 2026).
-- New YouTube uploads from the PLCC channel (@plccgracelove) are copied into sermons every 6 hours
-- (/api/warm?task=sermon-import). The media team can add a Luganda summary or hide a video
-- in Canaan → Sermon Manager. Tribes shows the library at /sermons.
-- Adds columns only; changes no existing data. Safe to run more than once.

alter table public.sermons add column if not exists youtube_video_id text;
alter table public.sermons add column if not exists thumbnail_url text;
alter table public.sermons add column if not exists summary_lg text;
alter table public.sermons add column if not exists source text not null default 'manual';
alter table public.sermons add column if not exists hidden boolean not null default false;

create unique index if not exists sermons_youtube_video_id_uidx
  on public.sermons (youtube_video_id) where youtube_video_id is not null;
create index if not exists sermons_visible_date_idx on public.sermons (date desc) where hidden = false;
