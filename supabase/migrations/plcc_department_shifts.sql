-- Department team rota (Dec 2026): Canaan → Departments → Schedule.
-- Leaders create duty shifts (optionally weekly) and assign people; members sign up,
-- confirm or decline. Apply after plcc_department_assignments.sql. Server-only. Safe to re-run.
CREATE TABLE IF NOT EXISTS public.department_shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  series_id uuid,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  location text NOT NULL DEFAULT '' CHECK (char_length(location) <= 120),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  slots smallint NOT NULL DEFAULT 1 CHECK (slots BETWEEN 1 AND 50),
  activity_id uuid REFERENCES public.department_activities(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS department_shifts_dept_start_idx ON public.department_shifts (department_id, starts_at);
CREATE INDEX IF NOT EXISTS department_shifts_series_idx ON public.department_shifts (series_id);

CREATE TABLE IF NOT EXISTS public.department_shift_people (
  shift_id uuid NOT NULL REFERENCES public.department_shifts(id) ON DELETE CASCADE,
  department_id uuid NOT NULL,
  user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'ASSIGNED' CHECK (status IN ('ASSIGNED', 'CONFIRMED', 'DECLINED')),
  signed_up boolean NOT NULL DEFAULT false,
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (shift_id, user_id),
  FOREIGN KEY (department_id, user_id)
    REFERENCES public.department_members (department_id, user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS department_shift_people_user_idx ON public.department_shift_people (user_id);

ALTER TABLE public.department_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.department_shift_people ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.department_shifts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.department_shift_people FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.department_shifts TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.department_shift_people TO service_role;
NOTIFY pgrst, 'reload schema';
