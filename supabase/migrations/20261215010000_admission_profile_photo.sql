BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS admission_photo_required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS admission_photo_url text,
  ADD COLUMN IF NOT EXISTS admission_photo_reason text,
  ADD COLUMN IF NOT EXISTS admission_photo_waived boolean NOT NULL DEFAULT false;
-- Existing accounts retain their original admission requirements.
ALTER TABLE public.users ALTER COLUMN admission_photo_required SET DEFAULT true;

CREATE OR REPLACE FUNCTION public.guard_admission_profile_photo()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE submitting boolean; admitting boolean;
BEGIN
  IF TG_OP='INSERT' THEN
    IF current_user IN ('anon','authenticated') THEN
      NEW.admission_photo_required := true;
      NEW.admission_photo_url := NULL;
      NEW.admission_photo_reason := NULL;
      NEW.admission_photo_waived := false;
    END IF;
    RETURN NEW;
  END IF;

  IF current_user IN ('anon','authenticated') AND
    (ROW(NEW.admission_photo_required,NEW.admission_photo_url,NEW.admission_photo_reason,NEW.admission_photo_waived)
      IS DISTINCT FROM ROW(OLD.admission_photo_required,OLD.admission_photo_url,OLD.admission_photo_reason,OLD.admission_photo_waived)) THEN
    RAISE EXCEPTION 'Only the authorized server can change admission photo status.' USING ERRCODE='42501';
  END IF;
  IF OLD.role::text <> 'PENDING' OR NOT OLD.admission_photo_required THEN RETURN NEW; END IF;

  submitting := NEW.notification_prefs #>> '{onboarding,completedAt}' IS NOT NULL
    AND NEW.notification_prefs #>> '{onboarding,completedAt}' IS DISTINCT FROM
      OLD.notification_prefs #>> '{onboarding,completedAt}';
  admitting := NEW.role::text <> 'PENDING';
  IF submitting OR admitting THEN
    IF submitting AND NOT EXISTS (
      SELECT 1 FROM public.signup_contact_verifications v
      WHERE v.user_id=NEW.id AND (
        (v.method='email' AND v.contact=lower(trim(coalesce(NEW.email,''))))
        OR (v.method='phone' AND regexp_replace(v.contact,'[^0-9]','','g') <> ''
          AND regexp_replace(v.contact,'[^0-9]','','g')=regexp_replace(coalesce(NEW.phone,''),'[^0-9]','','g'))
      )
    ) THEN
      RAISE EXCEPTION 'Verification needed before submitting your profile.' USING ERRCODE='23514';
    END IF;
    IF NOT NEW.admission_photo_waived AND
      (NEW.admission_photo_url IS NULL OR NEW.admission_photo_reason IS NOT NULL) THEN
      RAISE EXCEPTION 'Add a profile photo before submitting your application.' USING ERRCODE='23514';
    END IF;
    IF NEW.notification_prefs #>> '{onboarding,completedAt}' IS NULL THEN
      RAISE EXCEPTION 'Complete the applicant profile before admission.' USING ERRCODE='23514';
    END IF;
  END IF;
  -- Only show the reviewed photo as the member avatar when the account is admitted.
  IF admitting AND NOT NEW.admission_photo_waived THEN NEW.avatar_url := NEW.admission_photo_url; END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS guard_admission_profile_photo ON public.users;
CREATE TRIGGER guard_admission_profile_photo BEFORE INSERT OR UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.guard_admission_profile_photo();

COMMIT;
