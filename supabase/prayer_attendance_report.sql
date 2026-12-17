-- Prayer Attendance report for PLCC Canaan (Dec 2026).
-- Reads the Ka Link call records the LiveKit webhook already keeps
-- (community_huddle_sessions + community_huddle_attendance) and summarises them in the database,
-- so leaders on mobile data download only the totals.
-- Adds one small table for follow-up of new members who have not joined a call yet.
-- Only the server (service role) can call these. Safe to run more than once.

create table if not exists public.prayer_attendance_followups (
  user_id uuid primary key references public.users(id) on delete cascade,
  assigned_to uuid references public.users(id) on delete set null,
  assigned_by uuid references public.users(id) on delete set null,
  contacted_at timestamptz,
  contacted_by uuid references public.users(id) on delete set null,
  note text check (note is null or char_length(note) <= 500),
  updated_at timestamptz not null default now()
);
alter table public.prayer_attendance_followups enable row level security;
revoke all on public.prayer_attendance_followups from anon, authenticated;

-- Who counts: signed-in members and admitted guests. Bots and workers (translation, recording) do not.
create or replace function public.prayer_attendance_counts(p_identity text, p_user uuid)
returns boolean language sql immutable as $$
  select p_user is not null or p_identity like 'guest-%'
$$;

-- Summary for a date range: totals, sessions, busiest times (Kampala), weekly trend.
create or replace function public.prayer_attendance_summary(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with s as (
    select hs.id, hs.channel_id, hs.started_at, hs.ended_at,
           coalesce(c.name, 'Ka Link room') as room
    from community_huddle_sessions hs
    left join chat_channels c on c.id = hs.channel_id
    where hs.started_at >= p_from and hs.started_at < p_to
  ),
  a as (
    select a.session_id, a.identity, a.user_id,
           greatest(0, extract(epoch from (coalesce(a.left_at, s.ended_at, now()) - a.joined_at)) / 60.0) as minutes
    from community_huddle_attendance a
    join s on s.id = a.session_id
    where prayer_attendance_counts(a.identity, a.user_id)
  ),
  per as (
    select s.id, s.room, s.channel_id, s.started_at, s.ended_at,
           count(distinct a.identity) as attendees,
           coalesce(avg(a.minutes), 0) as avg_minutes
    from s left join a on a.session_id = s.id
    group by s.id, s.room, s.channel_id, s.started_at, s.ended_at
  ),
  heat as (
    select extract(dow from (started_at at time zone 'Africa/Kampala'))::int as dow,
           extract(hour from (started_at at time zone 'Africa/Kampala'))::int as hour,
           round(avg(attendees)::numeric, 1) as avg_attendees,
           count(*) as sessions
    from per group by 1, 2
  ),
  top_rooms as (
    select room from per group by room order by sum(attendees) desc limit 5
  ),
  trend as (
    select date_trunc('week', started_at at time zone 'Africa/Kampala')::date as week, room,
           sum(attendees) as attendees, count(*) as sessions
    from per where room in (select room from top_rooms)
    group by 1, 2
  )
  select jsonb_build_object(
    'totals', jsonb_build_object(
      'sessions', (select count(*) from per),
      'uniqueAttendees', (select count(distinct coalesce(user_id::text, identity)) from a),
      'avgPerSession', (select coalesce(round(avg(attendees)::numeric, 1), 0) from per),
      'avgMinutes', (select coalesce(round(avg(minutes)::numeric, 0), 0) from a)
    ),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'room', room, 'channelId', channel_id, 'startedAt', started_at, 'endedAt', ended_at,
        'attendees', attendees, 'avgMinutes', round(avg_minutes::numeric, 0)
      ) order by started_at desc)
      from (select * from per order by started_at desc limit 200) x
    ), '[]'::jsonb),
    'heatmap', coalesce((select jsonb_agg(jsonb_build_object('dow', dow, 'hour', hour, 'avg', avg_attendees, 'sessions', sessions)) from heat), '[]'::jsonb),
    'trend', coalesce((select jsonb_agg(jsonb_build_object('week', week, 'room', room, 'attendees', attendees, 'sessions', sessions) order by week) from trend), '[]'::jsonb)
  );
$$;

-- People in one session (leadership drill-down).
create or replace function public.prayer_attendance_session_people(p_session uuid)
returns table (name text, joined_at timestamptz, left_at timestamptz, minutes int)
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(u.name, a.display_name) as name, a.joined_at, a.left_at,
         greatest(0, round(extract(epoch from (coalesce(a.left_at, hs.ended_at, now()) - a.joined_at)) / 60.0))::int as minutes
  from community_huddle_attendance a
  join community_huddle_sessions hs on hs.id = a.session_id
  left join users u on u.id = a.user_id
  where a.session_id = p_session and prayer_attendance_counts(a.identity, a.user_id)
  order by a.joined_at;
$$;

-- Members who joined PLCC ONE in the last p_days and have never been in a Ka Link call.
create or replace function public.prayer_attendance_not_joined(p_days int default 30)
returns table (
  user_id uuid, name text, phone text, email text, joined_at timestamptz,
  admitted_at timestamptz, assigned_to uuid, assigned_to_name text, contacted_at timestamptz, note text
)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, u.name, u.phone, u.email, u.created_at,
         (select max(l.created_at) from audit_logs l
           where l.action = 'New Member Admitted' and l.resource_id = u.id::text) as admitted_at,
         f.assigned_to, au.name, f.contacted_at, f.note
  from users u
  left join prayer_attendance_followups f on f.user_id = u.id
  left join users au on au.id = f.assigned_to
  where u.created_at >= now() - make_interval(days => greatest(1, least(p_days, 365)))
    and upper(coalesce(u.role::text, '')) not in ('PENDING', 'GUEST', 'KIOSK')
    and not exists (select 1 from community_huddle_attendance a where a.user_id = u.id)
  order by u.created_at desc
  limit 500;
$$;

revoke all on function public.prayer_attendance_summary(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.prayer_attendance_session_people(uuid) from public, anon, authenticated;
revoke all on function public.prayer_attendance_not_joined(int) from public, anon, authenticated;
grant execute on function public.prayer_attendance_summary(timestamptz, timestamptz) to service_role;
grant execute on function public.prayer_attendance_session_people(uuid) to service_role;
grant execute on function public.prayer_attendance_not_joined(int) to service_role;
