-- Dec 11 2026: "Who gets to see this" — department announcements can be for the department's leaders only.
-- Null / 'department' = every member; 'leaders' = Head, Assistant Head, Secretary, Treasurer. Public ones use public_announcement_id.
ALTER TABLE public.department_announcements ADD COLUMN IF NOT EXISTS audience text;
