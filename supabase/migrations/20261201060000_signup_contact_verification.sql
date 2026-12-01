begin;

create table if not exists public.signup_contact_verifications (
  user_id uuid not null references auth.users(id) on delete cascade,
  method text not null check (method in ('email', 'phone')),
  contact text not null,
  verified_at timestamptz not null default now(),
  primary key (user_id, method)
);

alter table public.signup_contact_verifications enable row level security;
revoke all on public.signup_contact_verifications from public, anon, authenticated;
grant select, insert, update on public.signup_contact_verifications to service_role;

create or replace function public.guard_signup_admission()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if current_user in ('anon', 'authenticated') and
       upper(coalesce(new.role::text, 'PENDING')) <> 'PENDING' then
      raise exception 'New signups must start in Pending.' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.role is not distinct from old.role then
    return new;
  end if;

  if current_user in ('anon', 'authenticated') then
    raise exception 'Only an authorized server can change account roles.' using errcode = '42501';
  end if;

  if upper(old.role::text) = 'PENDING' and upper(new.role::text) <> 'PENDING' and
     not exists (
       select 1 from public.signup_contact_verifications v
       where v.user_id = new.id and (
         (v.method = 'email' and v.contact = lower(trim(coalesce(new.email, ''))))
         or (v.method = 'phone' and regexp_replace(v.contact, '[^0-9]', '', 'g') =
             regexp_replace(coalesce(new.phone, ''), '[^0-9]', '', 'g'))
       )
     ) then
    raise exception 'Verification needed before approval.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_signup_admission on public.users;
create trigger guard_signup_admission
before insert or update of role on public.users
for each row execute function public.guard_signup_admission();

commit;
