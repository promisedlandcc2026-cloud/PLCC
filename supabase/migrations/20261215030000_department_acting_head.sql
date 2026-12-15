alter table public.department_members
  add column if not exists acting_head_until timestamptz;

create unique index if not exists department_one_acting_head
  on public.department_members (department_id)
  where acting_head_until is not null;

-- A roster change cannot carry a temporary appointment into another role.
create or replace function public.clear_acting_head_on_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.acting_head_until := null;
  return new;
end;
$$;

drop trigger if exists department_member_clear_acting_head on public.department_members;
create trigger department_member_clear_acting_head
  before update of dept_role on public.department_members
  for each row when (old.dept_role is distinct from new.dept_role)
  execute function public.clear_acting_head_on_role_change();

create or replace function public.clear_acting_head_on_archive()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.department_members
    set acting_head_until = null
    where department_id = new.id and acting_head_until is not null;
  return new;
end;
$$;

drop trigger if exists department_clear_acting_head_on_archive on public.departments;
create trigger department_clear_acting_head_on_archive
  after update of is_active on public.departments
  for each row when (old.is_active and not new.is_active)
  execute function public.clear_acting_head_on_archive();

-- The API resolves church-wide admin rights. This service-only function also
-- checks the permanent Head and Assistant Head assignments while holding locks.
create or replace function public.set_department_acting_head(
  p_department_id uuid,
  p_actor_id uuid,
  p_is_admin boolean,
  p_assistant_id uuid,
  p_until timestamptz
)
returns text
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.departments
    where id = p_department_id and is_active
    for update;
  if not found then return 'inactive'; end if;

  perform 1 from public.department_members
    where department_id = p_department_id
      and (user_id in (p_actor_id, p_assistant_id) or acting_head_until is not null)
    order by user_id
    for update;

  if p_is_admin is not true and not exists (
    select 1 from public.department_members
    where department_id = p_department_id and user_id = p_actor_id and dept_role = 'HEAD'
  ) then return 'forbidden'; end if;

  if p_assistant_id is not null then
    if p_until is null or p_until <= now() or not isfinite(p_until) then return 'invalid_end'; end if;
    if not exists (
      select 1 from public.department_members m
      join public.users u on u.id = m.user_id
      where m.department_id = p_department_id and m.user_id = p_assistant_id
        and m.dept_role = 'ASSISTANT_HEAD'
        and upper(u.role::text) not in ('PENDING', 'GUEST', 'KIOSK')
    ) then return 'invalid_assistant'; end if;
  end if;

  update public.department_members set acting_head_until = null
    where department_id = p_department_id and acting_head_until is not null;

  if p_assistant_id is not null then
    update public.department_members set acting_head_until = p_until
      where department_id = p_department_id and user_id = p_assistant_id;
  end if;
  return 'ok';
end;
$$;

revoke all on function public.set_department_acting_head(uuid, uuid, boolean, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.set_department_acting_head(uuid, uuid, boolean, uuid, timestamptz) to service_role;
