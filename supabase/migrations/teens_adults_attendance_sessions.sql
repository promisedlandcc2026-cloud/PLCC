BEGIN;

ALTER TABLE public.attendance_sessions
  DROP CONSTRAINT attendance_sessions_type_chk,
  ADD CONSTRAINT attendance_sessions_type_chk
    CHECK (type IN ('worship', 'event', 'serve', 'bible_study', 'kids', 'teens', 'adults', 'other'));

COMMENT ON COLUMN public.attendance_sessions.type IS
  'worship | event | serve | bible_study | kids | teens | adults | other. type=event requires event_id.';

-- Extend each installed check-in function's general-session allowlist in place.
-- This keeps its current implementation, permissions, and kids-only rules intact.
DO $migration$
DECLARE
  signature regprocedure;
  definition text;
  old_guard constant text := 'v_session.type NOT IN (''worship'', ''event'', ''serve'', ''bible_study'',';
  new_guard constant text := old_guard || ' ''teens'', ''adults'',';
BEGIN
  FOREACH signature IN ARRAY ARRAY[
    'public.attendance_checkin_member(uuid,uuid,text,uuid)'::regprocedure,
    'public.attendance_checkin_by_card_hash(uuid,text,uuid)'::regprocedure,
    'public.attendance_self_checkin(uuid,uuid)'::regprocedure
  ] LOOP
    definition := pg_get_functiondef(signature);
    IF strpos(definition, new_guard) > 0 THEN
      CONTINUE;
    END IF;
    IF strpos(definition, old_guard) = 0 THEN
      RAISE EXCEPTION 'Unexpected session type guard in %', signature;
    END IF;
    EXECUTE replace(definition, old_guard, new_guard);
  END LOOP;
END;
$migration$;

COMMIT;
