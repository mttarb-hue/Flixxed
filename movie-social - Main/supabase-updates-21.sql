-- Review spoiler flag
alter table public.reviews
  add column if not exists contains_spoilers boolean not null default false;