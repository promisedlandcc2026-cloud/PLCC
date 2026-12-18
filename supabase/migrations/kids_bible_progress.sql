-- My Bible progress (Dec 2026): stars a child earns in Kids View > My Bible, saved to
-- their PLCC account so they can carry on from another device. One row per child.
-- earned = stars per activity, e.g. {"story:jericho": 3, "quiz:jericho-quiz": 7, "place:hebron": 1}.
-- Merging keeps the best result for each activity, so two devices never wipe each other out.
-- Server-only (service role), like word_of_faith_results. Safe to run more than once.
CREATE TABLE IF NOT EXISTS public.kids_bible_progress (
  child_member_id uuid PRIMARY KEY REFERENCES public.members(id) ON DELETE CASCADE,
  earned jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
ALTER TABLE public.kids_bible_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.kids_bible_progress FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.kids_bible_progress_merge(p_child uuid, p_earned jsonb, p_by uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  merged jsonb;
BEGIN
  INSERT INTO kids_bible_progress (child_member_id, earned, updated_by)
  VALUES (p_child, '{}'::jsonb, p_by)
  ON CONFLICT (child_member_id) DO NOTHING;

  -- one save at a time per child
  PERFORM 1 FROM kids_bible_progress WHERE child_member_id = p_child FOR UPDATE;

  SELECT COALESCE(jsonb_object_agg(k, v), '{}'::jsonb) INTO merged
  FROM (
    SELECT key AS k, MAX(value::int) AS v
    FROM (
      SELECT e.key, e.value
      FROM kids_bible_progress p, jsonb_each_text(p.earned) e
      WHERE p.child_member_id = p_child
      UNION ALL
      SELECT e.key, e.value FROM jsonb_each_text(COALESCE(p_earned, '{}'::jsonb)) e
    ) both_copies
    GROUP BY key
  ) best;

  UPDATE kids_bible_progress
  SET earned = merged, updated_at = now(), updated_by = p_by
  WHERE child_member_id = p_child;

  RETURN merged;
END;
$$;

REVOKE ALL ON FUNCTION public.kids_bible_progress_merge(uuid, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kids_bible_progress_merge(uuid, jsonb, uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
