-- ============================================================
-- Flixxed update 24: ensure community title fields exist
-- Run this file in Supabase SQL Editor.
-- Safe to re-run.
-- ============================================================

alter table public.communities
  add column if not exists tmdb_id integer;

alter table public.communities
  add column if not exists media_type text;

alter table public.communities
  add column if not exists title_name text;

-- Refresh PostgREST's schema cache so the new columns are visible to the app.
notify pgrst, 'reload schema';
