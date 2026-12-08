create table if not exists public.ka_link_department_room_grants (
  department_id uuid not null references public.departments(id) on delete cascade,
  channel_id uuid not null references public.chat_channels(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  primary key (department_id, channel_id, user_id)
);
alter table public.ka_link_department_room_grants enable row level security;
revoke all on public.ka_link_department_room_grants from anon, authenticated;

grant select, insert on public.ka_link_department_room_grants to service_role;
