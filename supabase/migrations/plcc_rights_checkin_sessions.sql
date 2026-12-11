-- PLCC ONE right "Check-in sessions" (Dec 11 2026): create, open, edit and close
-- attendance (check-in) sessions without being Admin Staff / Secretary.
-- Managed in PLCC Canaan → Admin → Ka Link Team → PLCC ONE rights.
ALTER TABLE public.plcc_rights ADD COLUMN IF NOT EXISTS checkin_sessions boolean NOT NULL DEFAULT false;
