-- Ka Link lists non-prayer group channels on its Ministries tab.
-- Retain explicit membership and legacy participants when locking these rooms.
BEGIN;

CREATE TEMP TABLE ka_link_channels_to_lock ON COMMIT DROP AS
SELECT id, created_by
FROM public.chat_channels
WHERE (
  visibility IN ('open', 'ministry')
  OR (NULLIF(BTRIM(visibility), '') IS NULL AND type IN ('public', 'group', 'private'))
)
AND name NOT LIKE 'DM\_%'
AND TRIM(REGEXP_REPLACE(LOWER(name), '[^a-z0-9]+', ' ', 'g')) NOT IN (
  'morning glory', 'lunch hour', 'lunch hour prayer', 'lunchtime prayer',
  'midnight watch', 'midnight prayer', 'upper room', 'the upper room',
  'intercessors', 'intercessor channel', 'intercessors room'
);

INSERT INTO public.chat_room_members (channel_id, user_id, role, source)
SELECT c.id, c.created_by, 'moderator', 'manual'
FROM ka_link_channels_to_lock c
JOIN public.users u ON u.id = c.created_by
ON CONFLICT (channel_id, user_id) DO UPDATE SET role = 'moderator', source = 'manual';

DELETE FROM public.chat_room_members m
USING ka_link_channels_to_lock c
WHERE m.channel_id = c.id AND m.source = 'ministry_sync' AND m.role = 'member';

UPDATE public.chat_channels c
SET type = 'private', visibility = 'private'
FROM ka_link_channels_to_lock target
WHERE c.id = target.id;

COMMIT;
