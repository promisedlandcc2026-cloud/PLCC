create unique index if not exists user_notifications_admission_dedupe_idx
  on public.user_notifications (user_id, source_id)
  where type = 'assignment' and link = '/admit-members' and source_id is not null;
