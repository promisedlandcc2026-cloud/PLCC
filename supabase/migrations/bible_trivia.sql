-- Who Knows the Bible Better? (Dec 2026): PLCC Bible trivia in PLCC ONE (/community/games/bible-trivia).
-- Server-only (service role). Safe to run more than once.
CREATE TABLE IF NOT EXISTS public.trivia_challenges (
  code text PRIMARY KEY,
  creator_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category text NOT NULL,
  difficulty smallint NOT NULL DEFAULT 0,
  timer_sec smallint NOT NULL DEFAULT 0,
  question_ids text[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.trivia_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('solo', 'daily', 'challenge')),
  category text NOT NULL,
  difficulty smallint NOT NULL DEFAULT 0,
  timer_sec smallint NOT NULL DEFAULT 0,
  question_ids text[] NOT NULL,
  answers jsonb NOT NULL DEFAULT '[]'::jsonb,
  score integer NOT NULL,
  correct integer NOT NULL,
  total integer NOT NULL,
  best_streak integer NOT NULL DEFAULT 0,
  duration_ms integer NOT NULL DEFAULT 0,
  day_key date NOT NULL,
  challenge_code text REFERENCES public.trivia_challenges(code) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS trivia_sessions_one_daily ON public.trivia_sessions (user_id, day_key) WHERE mode = 'daily';
CREATE INDEX IF NOT EXISTS trivia_sessions_user_idx ON public.trivia_sessions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS trivia_sessions_day_idx ON public.trivia_sessions (day_key);
CREATE INDEX IF NOT EXISTS trivia_sessions_challenge_idx ON public.trivia_sessions (challenge_code);
ALTER TABLE public.trivia_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trivia_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.trivia_challenges FROM anon, authenticated;
REVOKE ALL ON public.trivia_sessions FROM anon, authenticated;
NOTIFY pgrst, 'reload schema';
