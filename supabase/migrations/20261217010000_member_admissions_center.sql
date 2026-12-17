-- PLCC ONE Member Admissions Center (Dec 17 2026).
-- Safe to run more than once. Adds nothing to existing accounts and deletes nothing.
BEGIN;

-- Staff-only notes about an application. Applicants cannot read this table.
CREATE TABLE IF NOT EXISTS public.admission_records (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  duplicates_cleared uuid[] NOT NULL DEFAULT '{}',
  reminded_at timestamptz,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  deleted_reason text,
  deleted_note text,
  CHECK (deleted_at IS NULL OR deleted_reason IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS admission_records_deleted_idx
  ON public.admission_records (deleted_at) WHERE deleted_at IS NOT NULL;
ALTER TABLE public.admission_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admission_records FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admission_records TO service_role;

-- Locks the account first, so it cannot be admitted and deleted at the same moment.
CREATE OR REPLACE FUNCTION public.delete_pending_applicant(p_user uuid, p_by uuid, p_reason text, p_note text)
RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  PERFORM 1 FROM public.users WHERE id = p_user AND role::text = 'PENDING' FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.admission_records AS r (user_id, deleted_at, deleted_by, deleted_reason, deleted_note)
  VALUES (p_user, now(), p_by, p_reason, p_note)
  ON CONFLICT (user_id) DO UPDATE
    SET deleted_at = now(), deleted_by = p_by, deleted_reason = p_reason, deleted_note = p_note
    WHERE r.deleted_at IS NULL;
  RETURN FOUND;
END $$;

-- Claims a reminder, so two people pressing the button send one email, not two.
CREATE OR REPLACE FUNCTION public.claim_admission_reminders(p_users uuid[])
RETURNS SETOF uuid LANGUAGE sql SET search_path='' AS $$
  INSERT INTO public.admission_records AS r (user_id, reminded_at)
  SELECT u.id, now() FROM public.users u WHERE u.id = ANY(p_users) AND u.role::text = 'PENDING'
  ON CONFLICT (user_id) DO UPDATE SET reminded_at = now()
    WHERE r.deleted_at IS NULL AND (r.reminded_at IS NULL OR r.reminded_at < now() - interval '24 hours')
  RETURNING user_id;
$$;
REVOKE ALL ON FUNCTION public.delete_pending_applicant(uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_admission_reminders(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_pending_applicant(uuid,uuid,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_admission_reminders(uuid[]) TO service_role;

-- A deleted application cannot continue or be approved from any screen until it is restored.
CREATE OR REPLACE FUNCTION public.guard_deleted_applicant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF OLD.role::text = 'PENDING'
    AND ROW(NEW.role, NEW.notification_prefs, NEW.admission_photo_url)
      IS DISTINCT FROM ROW(OLD.role, OLD.notification_prefs, OLD.admission_photo_url)
    AND EXISTS (SELECT 1 FROM public.admission_records r WHERE r.user_id = OLD.id AND r.deleted_at IS NOT NULL) THEN
    RAISE EXCEPTION 'This application was deleted by Admissions.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_deleted_applicant() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS guard_deleted_applicant ON public.users;
CREATE TRIGGER guard_deleted_applicant BEFORE UPDATE OF role, notification_prefs, admission_photo_url
ON public.users FOR EACH ROW EXECUTE FUNCTION public.guard_deleted_applicant();

-- Applicants can only be removed by the server, never straight from a browser.
CREATE OR REPLACE FUNCTION public.guard_applicant_delete()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF current_user IN ('anon','authenticated') AND OLD.role::text = 'PENDING' THEN
    RAISE EXCEPTION 'Only the authorized server can delete an applicant.' USING ERRCODE = '42501';
  END IF;
  RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS guard_applicant_delete ON public.users;
CREATE TRIGGER guard_applicant_delete BEFORE DELETE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.guard_applicant_delete();

COMMIT;
NOTIFY pgrst, 'reload schema';
