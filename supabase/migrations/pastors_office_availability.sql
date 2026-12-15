BEGIN;

CREATE TABLE IF NOT EXISTS public.pastoral_office_schedules (
  office_id uuid PRIMARY KEY REFERENCES public.pastoral_offices(id) ON DELETE CASCADE,
  hours jsonb NOT NULL DEFAULT '[]',
  cutoff time
);
ALTER TABLE public.pastoral_office_schedules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pastoral_office_schedules FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.pastoral_office_schedules TO service_role;

CREATE OR REPLACE FUNCTION public.pastoral_set_schedule(p_actor uuid,p_office uuid,p_hours jsonb,p_cutoff time)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  PERFORM 1 FROM public.pastoral_offices o JOIN public.users u ON u.id=o.pastor_user_id
    WHERE o.id=p_office AND o.pastor_user_id=p_actor AND u.role NOT IN ('PENDING','GUEST','KIOSK','ACCOUNTANT')
    FOR UPDATE OF o;
  IF NOT FOUND THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
  INSERT INTO public.pastoral_office_schedules(office_id,hours,cutoff) VALUES(p_office,p_hours,p_cutoff)
    ON CONFLICT (office_id) DO UPDATE SET hours=EXCLUDED.hours,cutoff=EXCLUDED.cutoff;
END $$;
REVOKE ALL ON FUNCTION public.pastoral_set_schedule(uuid,uuid,jsonb,time) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pastoral_set_schedule(uuid,uuid,jsonb,time) TO service_role;

CREATE OR REPLACE FUNCTION public.pastoral_check_availability(p_office uuid,p_start timestamptz,p_end timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  schedule public.pastoral_office_schedules%ROWTYPE;
  local_start timestamp := p_start AT TIME ZONE 'Africa/Kampala';
  local_end timestamp := p_end AT TIME ZONE 'Africa/Kampala';
BEGIN
  PERFORM 1 FROM public.pastoral_offices WHERE id=p_office FOR UPDATE;
  SELECT * INTO schedule FROM public.pastoral_office_schedules WHERE office_id=p_office;
  IF EXISTS (SELECT 1 FROM public.pastoral_time_blocks b WHERE b.office_id=p_office
    AND p_start<b.ends_at AND (CASE WHEN p_end IS NULL THEN p_start>=b.starts_at ELSE p_end>b.starts_at END))
    OR (schedule.cutoff IS NOT NULL AND (local_start::time>=schedule.cutoff OR
      (local_end IS NOT NULL AND (local_end::date<>local_start::date OR local_end::time>schedule.cutoff))))
    OR (jsonb_array_length(schedule.hours)>0 AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(schedule.hours) AS slot
      WHERE (slot->>'day'):: integer=extract(dow FROM local_start)
        AND (slot->>'start')::time<=local_start::time AND local_start::time<(slot->>'end')::time
        AND (local_end IS NULL OR (local_end::date=local_start::date AND local_end::time<=(slot->>'end')::time))
    )) THEN
    RAISE EXCEPTION 'slot unavailable' USING ERRCODE='23P01';
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.pastoral_check_availability(uuid,timestamptz,timestamptz) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.pastoral_validate_booking()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF TG_TABLE_NAME='pastoral_requests' THEN
    IF NEW.preferred_start<=now() THEN RAISE EXCEPTION 'invalid time' USING ERRCODE='22023'; END IF;
    PERFORM public.pastoral_check_availability(NEW.office_id,NEW.preferred_start,NULL);
  ELSIF NEW.status='proposed' THEN
    IF NEW.starts_at<=now() THEN RAISE EXCEPTION 'invalid time' USING ERRCODE='22023'; END IF;
    PERFORM public.pastoral_check_availability(NEW.office_id,NEW.starts_at,NEW.ends_at);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.pastoral_validate_booking() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS pastoral_validate_preferred_time ON public.pastoral_requests;
CREATE TRIGGER pastoral_validate_preferred_time BEFORE INSERT ON public.pastoral_requests
  FOR EACH ROW EXECUTE FUNCTION public.pastoral_validate_booking();
DROP TRIGGER IF EXISTS pastoral_validate_proposed_time ON public.pastoral_appointments;
CREATE TRIGGER pastoral_validate_proposed_time BEFORE INSERT OR UPDATE OF starts_at,ends_at ON public.pastoral_appointments
  FOR EACH ROW EXECUTE FUNCTION public.pastoral_validate_booking();

-- Appointment workflow updates for Apostles use the regular bell outbox.
CREATE OR REPLACE FUNCTION public.pastoral_copy_apostles()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  INSERT INTO public.pastoral_notification_outbox(user_id,request_id,request_version)
    SELECT u.id,r.id,r.version FROM public.users u CROSS JOIN public.pastoral_requests r
    WHERE upper(u.role::text)='APOSTLE' AND u.id<>NEW.actor_id AND r.id=NEW.request_id
      AND NEW.action IN ('submit','propose','request_approval','approve','decline','cancel','complete','mark_no_show','request_reschedule')
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.pastoral_copy_apostles() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS pastoral_copy_apostles ON public.pastoral_office_events_audit;
CREATE TRIGGER pastoral_copy_apostles AFTER INSERT ON public.pastoral_office_events_audit
  FOR EACH ROW EXECUTE FUNCTION public.pastoral_copy_apostles();

CREATE OR REPLACE FUNCTION public.pastoral_set_time_block(p_actor uuid,p_office uuid,p_start timestamptz,p_end timestamptz,p_block uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM 1 FROM public.pastoral_offices o JOIN public.users u ON u.id=p_actor
    WHERE o.id=p_office AND (o.pastor_user_id=p_actor OR EXISTS (
      SELECT 1 FROM public.pastoral_office_assignments a WHERE a.office_id=o.id AND a.user_id=p_actor
        AND a.office_role='PASTORS_ASSISTANT' AND a.revoked_at IS NULL
    )) AND u.role NOT IN ('PENDING','GUEST','KIOSK','ACCOUNTANT') FOR UPDATE OF o;
  IF NOT FOUND THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
  IF p_block IS NULL THEN
    IF p_start IS NULL OR p_end IS NULL OR p_end<=p_start OR p_end>p_start+interval '31 days' THEN RAISE EXCEPTION 'invalid block' USING ERRCODE='22023'; END IF;
    IF EXISTS(SELECT 1 FROM public.pastoral_appointments a WHERE a.office_id=p_office AND a.status IN ('proposed','awaiting_approval','confirmed') AND a.starts_at<p_end AND p_start<a.ends_at) THEN RAISE EXCEPTION 'slot unavailable' USING ERRCODE='23P01'; END IF;
    INSERT INTO public.pastoral_time_blocks(office_id,starts_at,ends_at) VALUES(p_office,p_start,p_end) RETURNING id INTO v_id;
  ELSE
    DELETE FROM public.pastoral_time_blocks WHERE id=p_block AND office_id=p_office RETURNING id INTO v_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='22023'; END IF;
  END IF;
  INSERT INTO public.pastoral_time_block_audit(office_id,actor_id,block_id,action) VALUES(p_office,p_actor,v_id,CASE WHEN p_block IS NULL THEN 'created' ELSE 'removed' END);
  INSERT INTO public.user_notifications(user_id,type,title,body,link)
    SELECT u.id,'assignment','Pastor’s Office availability updated','Unavailable times changed. Open Pastor’s Office in Canaan for scheduling.','/pastors-office'
    FROM public.users u WHERE u.id<>p_actor AND (
      upper(u.role::text)='APOSTLE'
      OR u.id=(SELECT pastor_user_id FROM public.pastoral_offices WHERE id=p_office)
      OR EXISTS (SELECT 1 FROM public.pastoral_office_assignments a WHERE a.office_id=p_office
        AND a.user_id=u.id AND a.office_role='PASTORS_ASSISTANT' AND a.revoked_at IS NULL)
    );
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.pastoral_set_time_block(uuid,uuid,timestamptz,timestamptz,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pastoral_set_time_block(uuid,uuid,timestamptz,timestamptz,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.pastoral_deliver_inbox(p_limit integer DEFAULT 50)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE item public.pastoral_notification_outbox%ROWTYPE; delivered integer := 0;
BEGIN
  FOR item IN SELECT * FROM public.pastoral_notification_outbox WHERE status='pending' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT LEAST(GREATEST(COALESCE(p_limit,50),1),100)
  LOOP
    IF item.event_kind='reminder' AND NOT EXISTS (
      SELECT 1 FROM public.pastoral_requests r JOIN public.pastoral_appointments a ON a.request_id=r.id
      LEFT JOIN public.pastoral_notification_preferences p ON p.user_id=item.user_id
      WHERE r.id=item.request_id AND r.version=item.request_version AND r.status='confirmed' AND a.status='confirmed'
        AND a.starts_at>now() AND coalesce(p.reminders_enabled,true)
    ) THEN
      UPDATE public.pastoral_notification_outbox SET status='failed',attempts=attempts+1 WHERE id=item.id;
      CONTINUE;
    END IF;
    INSERT INTO public.user_notifications(user_id,type,title,body,link,source_id)
      SELECT item.user_id,'assignment',
        CASE WHEN item.event_kind='reminder' THEN 'Pastor’s Office appointment reminder' ELSE 'Pastor’s Office update' END,
        CASE WHEN item.event_kind='reminder' THEN 'You have an upcoming appointment. Open Canaan for the time.'
             ELSE 'You have an appointment update. Open Canaan to view it.' END,
        CASE WHEN r.requester_user_id=item.user_id THEN '/pastors-office?view=requests' ELSE '/pastors-office' END,
        item.request_id
      FROM public.pastoral_requests r WHERE r.id=item.request_id;
    UPDATE public.pastoral_notification_outbox SET status='sent',attempts=attempts+1 WHERE id=item.id;
    delivered := delivered + 1;
  END LOOP;
  RETURN delivered;
END $$;
REVOKE ALL ON FUNCTION public.pastoral_deliver_inbox(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pastoral_deliver_inbox(integer) TO service_role;

-- Email delivery tracks the same member update/reminder as the regular bell.
ALTER TABLE public.pastoral_notification_outbox ADD COLUMN IF NOT EXISTS email_sent_at timestamptz;

CREATE OR REPLACE FUNCTION public.pastoral_pending_emails(p_request uuid DEFAULT NULL)
RETURNS TABLE(id uuid,email text,event_kind text) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT n.id,u.email::text,n.event_kind
  FROM public.pastoral_notification_outbox n
  JOIN public.pastoral_requests r ON r.id=n.request_id AND r.requester_user_id=n.user_id AND r.version=n.request_version
  JOIN public.users u ON u.id=n.user_id
  LEFT JOIN public.pastoral_appointments a ON a.request_id=r.id
  LEFT JOIN public.pastoral_notification_preferences pref ON pref.user_id=n.user_id
  WHERE n.status='sent' AND n.email_sent_at IS NULL AND n.created_at>now()-interval '24 hours'
    AND (p_request IS NULL OR p_request=r.id) AND r.contact_preference='email' AND u.email IS NOT NULL
    AND (n.event_kind='update' OR (a.status='confirmed' AND a.starts_at>now() AND coalesce(pref.reminders_enabled,true)))
  ORDER BY n.created_at
  LIMIT 25
$$;
CREATE OR REPLACE FUNCTION public.pastoral_mark_email_sent(p_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  UPDATE public.pastoral_notification_outbox SET email_sent_at=now() WHERE id=p_id AND email_sent_at IS NULL
$$;
REVOKE ALL ON FUNCTION public.pastoral_pending_emails(uuid), public.pastoral_mark_email_sent(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pastoral_pending_emails(uuid), public.pastoral_mark_email_sent(uuid) TO service_role;

COMMIT;
