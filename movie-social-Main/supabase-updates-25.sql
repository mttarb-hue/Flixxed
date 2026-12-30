-- ============================================================
-- Flixxed update 25: watch region + community notification prefs
-- Run this file in Supabase SQL Editor.
-- Safe to re-run.
-- ============================================================

alter table public.profiles
  add column if not exists watch_region text;

alter table public.community_members
  add column if not exists notification_pref text not null default 'all';

alter table public.community_members
  drop constraint if exists community_members_notification_pref_check;

alter table public.community_members
  add constraint community_members_notification_pref_check
  check (notification_pref in ('all', 'posts_only', 'chats_only', 'chat_replies_only'));

notify pgrst, 'reload schema';