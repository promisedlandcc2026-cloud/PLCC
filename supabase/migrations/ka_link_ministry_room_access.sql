BEGIN;

-- NULL keeps the previous room policy. The Vault verifies Super Admin on every change.
ALTER TABLE public.chat_channels ADD COLUMN IF NOT EXISTS ministry_access text
  CHECK (ministry_access IN ('locked', 'department', 'signed_in'));

COMMIT;
