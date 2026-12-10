-- Prayer Wall (Dec 2026): when a member picks "Other", the short category they type (e.g. "Studies").
ALTER TABLE public.prayer_requests ADD COLUMN IF NOT EXISTS category_other text;
NOTIFY pgrst, 'reload schema';
