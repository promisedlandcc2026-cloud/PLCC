BEGIN;

ALTER TABLE public.department_announcements
  ADD COLUMN IF NOT EXISTS public_announcement_id uuid UNIQUE
  REFERENCES public.announcements(id) ON DELETE SET NULL;

-- Publish in the same transaction as the department post.
CREATE OR REPLACE FUNCTION public.sync_department_public_announcement()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.announcements (id, title, content, type, created_by, created_at)
    VALUES (NEW.public_announcement_id, NEW.title, NEW.body, 'ANNOUNCEMENT', NEW.created_by, NEW.created_at);
    RETURN NEW;
  END IF;

  DELETE FROM public.announcements WHERE id = OLD.public_announcement_id;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_department_public_announcement() FROM PUBLIC;

DROP TRIGGER IF EXISTS publish_department_announcement ON public.department_announcements;
CREATE TRIGGER publish_department_announcement
  BEFORE INSERT ON public.department_announcements
  FOR EACH ROW WHEN (NEW.public_announcement_id IS NOT NULL)
  EXECUTE FUNCTION public.sync_department_public_announcement();

DROP TRIGGER IF EXISTS unpublish_deleted_department_announcement ON public.department_announcements;
CREATE TRIGGER unpublish_deleted_department_announcement
  AFTER DELETE ON public.department_announcements
  FOR EACH ROW WHEN (OLD.public_announcement_id IS NOT NULL)
  EXECUTE FUNCTION public.sync_department_public_announcement();

COMMIT;
