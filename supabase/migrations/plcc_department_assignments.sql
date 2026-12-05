-- Apply after plcc_departments_phase2.sql. Access is through the authenticated Canaan API.
CREATE UNIQUE INDEX IF NOT EXISTS department_activities_department_id_id_idx
  ON public.department_activities (department_id, id);

CREATE TABLE IF NOT EXISTS public.department_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL,
  activity_id uuid NOT NULL,
  user_id uuid NOT NULL,
  duty text NOT NULL CHECK (char_length(duty) BETWEEN 1 AND 120),
  reporting_at timestamptz NOT NULL,
  instructions text NOT NULL DEFAULT '' CHECK (char_length(instructions) <= 2000),
  response text NOT NULL DEFAULT 'PENDING' CHECK (response IN ('PENDING', 'CONFIRMED', 'DECLINED')),
  UNIQUE (department_id, activity_id, user_id),
  FOREIGN KEY (department_id, activity_id)
    REFERENCES public.department_activities (department_id, id) ON DELETE CASCADE,
  FOREIGN KEY (department_id, user_id)
    REFERENCES public.department_members (department_id, user_id) ON DELETE CASCADE
);

ALTER TABLE public.department_assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.department_assignments FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.department_assignments TO service_role;

-- Existing activities remain team-only until a planner chooses otherwise.
ALTER TABLE public.department_activities
  ADD COLUMN IF NOT EXISTS visible_to_church boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.department_join_requests (
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  requested_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (department_id, user_id)
);

ALTER TABLE public.department_join_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.department_join_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.department_join_requests TO service_role;

-- Remove the pending request and add the member in the same transaction.
CREATE OR REPLACE FUNCTION public.decide_department_join(
  p_department uuid, p_user uuid, p_actor uuid, p_approve boolean
) RETURNS boolean LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  DELETE FROM public.department_join_requests
  WHERE department_id = p_department AND user_id = p_user;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p_approve THEN
    INSERT INTO public.department_members (department_id, user_id, added_by)
      VALUES (p_department, p_user, p_actor)
      ON CONFLICT (department_id, user_id) DO NOTHING;
  END IF;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.decide_department_join(uuid, uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decide_department_join(uuid, uuid, uuid, boolean) TO service_role;
