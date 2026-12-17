-- Prayer reminders for PLCC Ka Link (Dec 2026).
-- Members choose which prayer gatherings to be reminded about (5, 10 or 15 minutes before);
-- Super Admins, Pastors and Ka Link Admins set each gathering's days and start time (East Africa Time).
-- A Vercel cron (/api/warm?task=prayer-reminders, every 5 minutes) claims due reminders and pushes them
-- to members' Ka Link phones (push topic 'gathering'). Each reminder is sent at most once per gathering start.
-- Only the server (service role) reads or writes these tables. Safe to run more than once.

create table if not exists public.prayer_schedule (
  gathering_key text primary key
    check (gathering_key in ('morning-glory', 'lunch-hour', 'midnight-watch', 'upper-room', 'intercessors')),
  name text not null check (char_length(name) between 1 and 40),
  weekdays smallint[] not null default '{0,1,2,3,4,5,6}',  -- 0 = Sunday … 6 = Saturday
  start_time time not null,                                 -- East Africa Time (Africa/Kampala)
  active boolean not null default false,                    -- nothing is sent until an admin turns it on
  updated_by uuid,
  updated_at timestamptz not null default now()
);

-- Placeholder times, all OFF. Set the real times in Ka Link (Prayer Gathering → Reminders → Edit times).
insert into public.prayer_schedule (gathering_key, name, start_time, active) values
  ('morning-glory', 'Morning Glory', '05:00', false),
  ('lunch-hour', 'Lunch Hour', '13:00', false),
  ('midnight-watch', 'Midnight Watch', '00:00', false),
  ('upper-room', 'Upper Room', '19:00', false),
  ('intercessors', 'Intercessors', '18:00', false)
on conflict (gathering_key) do nothing;

create table if not exists public.prayer_reminder_prefs (
  user_id uuid not null,
  gathering_key text not null references public.prayer_schedule(gathering_key) on delete cascade,
  minutes_before smallint not null check (minutes_before in (5, 10, 15)),
  updated_at timestamptz not null default now(),
  primary key (user_id, gathering_key)
);

create table if not exists public.prayer_reminder_sends (
  user_id uuid not null,
  gathering_key text not null,
  occurrence_start timestamptz not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, gathering_key, occurrence_start)
);
create index if not exists prayer_reminder_sends_sent_at_idx on public.prayer_reminder_sends (sent_at);

alter table public.prayer_schedule enable row level security;
alter table public.prayer_reminder_prefs enable row level security;
alter table public.prayer_reminder_sends enable row level security;
revoke all on public.prayer_schedule, public.prayer_reminder_prefs, public.prayer_reminder_sends from anon, authenticated;

-- Claim every reminder that is due now (and record it so it is never sent twice).
-- Looks at today's and tomorrow's starts in Kampala, so a midnight gathering is reminded the evening before.
create or replace function public.prayer_reminders_claim(p_now timestamptz default now())
returns table (user_id uuid, gathering_key text, name text, minutes_before smallint, starts_at timestamptz)
language sql
security definer
set search_path = public
as $$
  with local_day as (
    select (p_now at time zone 'Africa/Kampala')::date as today
  ),
  occ as (
    select s.gathering_key, s.name,
           (((l.today + d.off) + s.start_time) at time zone 'Africa/Kampala') as starts_at
    from public.prayer_schedule s
    cross join local_day l
    cross join (values (0), (1)) as d(off)
    where s.active
      and extract(dow from (l.today + d.off))::smallint = any (s.weekdays)
  ),
  due as (
    select p.user_id, o.gathering_key, o.name, p.minutes_before, o.starts_at
    from occ o
    join public.prayer_reminder_prefs p on p.gathering_key = o.gathering_key
    where p_now >= o.starts_at - make_interval(mins => p.minutes_before)
      and p_now < o.starts_at
  ),
  cleanup as (
    delete from public.prayer_reminder_sends where sent_at < p_now - interval '14 days' returning 1
  ),
  ins as (
    insert into public.prayer_reminder_sends (user_id, gathering_key, occurrence_start)
    select user_id, gathering_key, starts_at from due
    on conflict do nothing
    returning user_id, gathering_key, occurrence_start
  )
  select d.user_id, d.gathering_key, d.name, d.minutes_before, d.starts_at
  from due d
  join ins i
    on i.user_id = d.user_id and i.gathering_key = d.gathering_key and i.occurrence_start = d.starts_at;
$$;

revoke all on function public.prayer_reminders_claim(timestamptz) from public, anon, authenticated;
grant execute on function public.prayer_reminders_claim(timestamptz) to service_role;
