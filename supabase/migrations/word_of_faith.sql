-- Word of Faith (Dec 2026): PLCC's daily Bible word puzzle in PLCC ONE (/community/word-of-faith).
-- One row per member per puzzle day (Uganda time). Server-only (service role), like sign_in_failures.
CREATE TABLE IF NOT EXISTS public.word_of_faith_results (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  puzzle_date date NOT NULL,
  puzzle_number integer NOT NULL,
  guesses text[] NOT NULL,
  attempts smallint NOT NULL CHECK (attempts BETWEEN 1 AND 6),
  won boolean NOT NULL,
  late boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, puzzle_date)
);
CREATE INDEX IF NOT EXISTS word_of_faith_results_date_idx ON public.word_of_faith_results (puzzle_date);
ALTER TABLE public.word_of_faith_results ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.word_of_faith_results FROM anon, authenticated;
NOTIFY pgrst, 'reload schema';
