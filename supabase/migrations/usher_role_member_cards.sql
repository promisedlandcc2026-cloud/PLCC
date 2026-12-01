-- Preserve member digital card eligibility when an approved member becomes an Usher.
CREATE OR REPLACE FUNCTION public.member_digital_card_is_approved_role(p_role text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT upper(trim(coalesce(p_role, ''))) IN (
    'SUPER_ADMIN',
    'PASTOR',
    'MINISTRY_LEADER',
    'FINANCE',
    'MEDIA_TEAM',
    'ADMIN_STAFF',
    'STAFF',
    'SECRETARY',
    'ASST_SECRETARY',
    'FIRST_LADY',
    'WORSHIP_TEAM',
    'SUNDAY_SCHOOL_TEACHER',
    'VOLUNTEER',
    'GUEST',
    'MEMBER',
    'USHER',
    'PARENT',
    'TEACHER',
    'YOUTH',
    'ADMIN',
    'USER'
  );
$$;
