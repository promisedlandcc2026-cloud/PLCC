-- Dec 11 2026: one optional button per announcement ("RSVP now", or any link with its own label).
ALTER TABLE public.department_announcements ADD COLUMN IF NOT EXISTS link_url text, ADD COLUMN IF NOT EXISTS link_label text;
ALTER TABLE public.announcements ADD COLUMN IF NOT EXISTS link_url text, ADD COLUMN IF NOT EXISTS link_label text;

-- Public department announcements carry their button into Canaan / Tribes Announcements.
CREATE OR REPLACE FUNCTION public.sync_department_public_announcement()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.announcements (id, title, content, type, created_by, created_at, link_url, link_label)
    VALUES (NEW.public_announcement_id, NEW.title, NEW.body, 'ANNOUNCEMENT', NEW.created_by, NEW.created_at, NEW.link_url, NEW.link_label);
    RETURN NEW;
  END IF;
  DELETE FROM public.announcements WHERE id = OLD.public_announcement_id;
  RETURN OLD;
END;
$function$;
