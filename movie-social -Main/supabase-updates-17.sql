-- Birthday for age verification (email sign-up)
-- Run in Supabase SQL Editor after supabase-updates-16.sql. Safe to re-run.

alter table public.profiles
  add column if not exists birthday date;

notify pgrst, 'reload schema';