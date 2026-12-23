-- ============================================================
-- Nested review replies
-- Run this entire file in Supabase SQL Editor. Safe to re-run.
-- ============================================================

alter table public.review_replies
  add column if not exists parent_id uuid references public.review_replies(id) on delete cascade;

create index if not exists review_replies_parent_id_idx
  on public.review_replies (parent_id, created_at);

notify pgrst, 'reload schema';
