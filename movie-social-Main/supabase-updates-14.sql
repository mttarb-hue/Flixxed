-- ============================================================
-- Community profile photo + admin community updates
-- Run this entire file in Supabase SQL Editor after supabase-updates-10.sql
-- Safe to re-run.
-- ============================================================

alter table public.communities
  add column if not exists avatar_url text;

drop policy if exists "communities_update" on public.communities;
create policy "communities_update" on public.communities
  for update using (public.is_community_admin(id));