-- A ministry room can be linked to one department at a time.
alter table public.departments
  add column if not exists ka_link_channel_id uuid references public.chat_channels(id) on delete set null;

create unique index if not exists departments_ka_link_channel_unique
  on public.departments (ka_link_channel_id)
  where ka_link_channel_id is not null;
