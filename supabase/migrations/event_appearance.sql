-- Event Appearance (Dec 12 2026): each event's own Hero Banner and Featured Event Image.
-- events.appearance = { "hero": {url,x,y,zoom,width,height} | null, "featured": {...} | null }
-- Null = the event uses the PLCC default artwork. Existing events and registrations are untouched.
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS appearance jsonb;

-- Reusable media library for event artwork (images live in the existing event-images storage).
-- Server-only: the API uses the service key; members never read it directly.
CREATE TABLE IF NOT EXISTS public.event_media_library (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url text NOT NULL,
  kind text NOT NULL DEFAULT 'general' CHECK (kind IN ('hero','featured','general')),
  width integer,
  height integer,
  file_name text,
  uploaded_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS event_media_library_recent ON public.event_media_library (created_at DESC);
ALTER TABLE public.event_media_library ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.event_media_library FROM anon, authenticated;
