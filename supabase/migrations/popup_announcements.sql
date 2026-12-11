-- Pop-up announcements (Dec 11 2026): leaders publish pop-ups to Canaan, Ka Link, Tribes and the website.
-- Server-only tables (the API uses the service key); members never read them directly.
CREATE TABLE IF NOT EXISTS public.popup_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  signature text,
  audience_department_id uuid REFERENCES public.departments(id) ON DELETE CASCADE, -- null = whole church
  platforms text[] NOT NULL DEFAULT '{canaan,kalink,tribes,website}',
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL,
  must_answer boolean NOT NULL DEFAULT true,
  volunteer_form boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  ended_by uuid REFERENCES public.users(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS public.popup_announcement_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id uuid NOT NULL REFERENCES public.popup_announcements(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  answer text NOT NULL CHECK (answer IN ('acknowledged','declined','registered')),
  form jsonb,
  source text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS popup_responses_by_announcement ON public.popup_announcement_responses (announcement_id);
CREATE UNIQUE INDEX IF NOT EXISTS popup_responses_one_per_member ON public.popup_announcement_responses (announcement_id, user_id) WHERE user_id IS NOT NULL;
ALTER TABLE public.popup_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.popup_announcement_responses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.popup_announcements, public.popup_announcement_responses FROM anon, authenticated;

-- Dec 11 2026: Luganda / Kiswahili versions ({ "lg": {title, body, signature}, "sw": {...} }).
ALTER TABLE public.popup_announcements ADD COLUMN IF NOT EXISTS translations jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Dec 11 2026: link a pop-up to an RSVP event ("Register" opens that event's sign-up page).
ALTER TABLE public.popup_announcements ADD COLUMN IF NOT EXISTS rsvp_event_id uuid REFERENCES public.events(id) ON DELETE SET NULL;

-- Dec 11 2026: choose the button's words, or make it open any link.
ALTER TABLE public.popup_announcements ADD COLUMN IF NOT EXISTS button_label text, ADD COLUMN IF NOT EXISTS link_url text;
