-- Allow "none" as a community notification preference (run after supabase-updates-25.sql).

alter table public.community_members
  drop constraint if exists community_members_notification_pref_check;

alter table public.community_members
  add constraint community_members_notification_pref_check
  check (notification_pref in ('all', 'posts_only', 'chats_only', 'chat_replies_only', 'none'));

notify pgrst, 'reload schema';