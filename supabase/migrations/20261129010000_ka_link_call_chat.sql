CREATE TABLE IF NOT EXISTS public.ka_link_call_chat (
  channel_id uuid NOT NULL REFERENCES public.chat_channels(id) ON DELETE CASCADE,
  id text NOT NULL,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  sender_name text NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  reply_to text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (channel_id, id)
);
CREATE INDEX IF NOT EXISTS ka_link_call_chat_room_time
  ON public.ka_link_call_chat (channel_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ka_link_call_chat_expiry ON public.ka_link_call_chat (created_at);
ALTER TABLE public.ka_link_call_chat ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ka_link_call_chat FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.ka_link_call_chat TO service_role;

CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule(
  'ka-link-call-chat-expiry',
  '* * * * *',
  $$DELETE FROM public.ka_link_call_chat WHERE created_at <= now() - interval '24 hours'$$
);
