-- Run after awc_bucks_phase_1.sql and awc_bucks_phase_2.sql.
BEGIN;

-- The claim reads the Bucks limits from this one-row table; make sure the row exists
-- (phase 1 creates it, but PLCC's database was found without it in Dec 2026).
INSERT INTO public.awc_bucks_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

-- Reserved for the game RPC. An inactive reason cannot be used in Give PLCC Bucks.
INSERT INTO public.awc_bucks_reasons(id,label,amount,active)
VALUES ('reveal_the_word','Reveal the Word',5,false)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.awc_bucks_claim_reveal_word(p_guardian uuid,p_child uuid,p_day date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_entry public.awc_bucks_ledger%ROWTYPE;
  v_key text := 'reveal-word/' || p_child::text || ':' || p_day::text;
  v_cap integer;
  v_daily_cap integer;
  v_total integer;
BEGIN
  IF p_guardian IS NULL OR p_child IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.users u WHERE u.id=p_guardian
      AND u.role::text NOT IN ('PENDING','GUEST','KIOSK')
  ) OR NOT public.awc_bucks_is_linked_parent(p_guardian,p_child) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE='P0001';
  END IF;
  IF p_day IS DISTINCT FROM (now() AT TIME ZONE 'Africa/Kampala')::date THEN
    RETURN jsonb_build_object('ok',false,'code','day_changed');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('awc_bucks:' || p_child::text,0));
  SELECT * INTO v_entry FROM public.awc_bucks_ledger WHERE idempotency_key=v_key;
  IF FOUND THEN
    RETURN jsonb_build_object('ok',true,'duplicate',true,'amount',v_entry.amount,
      'balance',public.awc_bucks_balance_of(p_child));
  END IF;

  -- Limits live in a one-row settings table. If that row is ever missing, recreate it
  -- with the standard limits instead of failing the child's reward (Dec 2026 fix).
  INSERT INTO public.awc_bucks_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
  SELECT weekly_cap_per_child,daily_cap_per_issuer_per_child INTO v_cap,v_daily_cap
  FROM public.awc_bucks_settings WHERE id;
  v_cap := coalesce(v_cap,100);
  v_daily_cap := coalesce(v_daily_cap,60);
  SELECT coalesce(sum(amount),0) INTO v_total
  FROM public.awc_bucks_ledger l
  WHERE l.child_member_id=p_child AND l.kind='award' AND l.created_at>=public.awc_bucks_week_start(now())
    AND NOT EXISTS (SELECT 1 FROM public.awc_bucks_ledger r WHERE r.reverses_id=l.id);
  IF v_total+5>v_cap THEN RETURN jsonb_build_object('ok',false,'code','weekly_cap'); END IF;

  SELECT coalesce(sum(amount),0) INTO v_total
  FROM public.awc_bucks_ledger l
  WHERE l.child_member_id=p_child AND l.issued_by=p_guardian AND l.kind='award'
    AND l.created_at>=public.awc_bucks_day_start(now())
    AND NOT EXISTS (SELECT 1 FROM public.awc_bucks_ledger r WHERE r.reverses_id=l.id);
  IF v_total+5>v_daily_cap THEN RETURN jsonb_build_object('ok',false,'code','daily_cap'); END IF;

  INSERT INTO public.awc_bucks_ledger
    (child_member_id,kind,amount,reason_id,reason_label,issued_by,issued_by_name,idempotency_key)
  VALUES (p_child,'award',5,'reveal_the_word','Reveal the Word',p_guardian,'Reveal the Word',v_key)
  RETURNING * INTO v_entry;

  PERFORM public.awc_bucks_audit(p_guardian,'awc_bucks.award',v_entry.id::text,
    jsonb_build_object('child',p_child,'reason','reveal_the_word','amount',5));
  RETURN jsonb_build_object('ok',true,'duplicate',false,'amount',5,
    'balance',public.awc_bucks_balance_of(p_child));
END $$;

REVOKE ALL ON FUNCTION public.awc_bucks_claim_reveal_word(uuid,uuid,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.awc_bucks_claim_reveal_word(uuid,uuid,date) TO service_role;
COMMIT;
