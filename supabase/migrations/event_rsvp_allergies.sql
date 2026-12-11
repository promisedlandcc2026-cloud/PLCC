-- Dec 11 2026: choose per event whether the RSVP asks about food allergies.
-- Null = not chosen (fellowship meals ask, simple sign-ups don't).
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS rsvp_ask_allergies boolean;
