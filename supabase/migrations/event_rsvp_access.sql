-- Per-event RSVP access (Dec 12 2026): Event RSVPs → Manage Access.
-- Super Admin gives a person View or Manage access to one event's RSVP list.
-- Server-only: the API uses the service key; members never read it directly.
CREATE TABLE IF NOT EXISTS public.event_rsvp_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  level text NOT NULL CHECK (level IN ('view','manage')),
  granted_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);
CREATE INDEX IF NOT EXISTS event_rsvp_access_by_user ON public.event_rsvp_access (user_id);
ALTER TABLE public.event_rsvp_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.event_rsvp_access FROM anon, authenticated;
