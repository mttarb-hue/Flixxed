-- Local email verification (Flixxed sends codes; Supabase auth emails not used).

alter table public.profiles
  add column if not exists email_verified_at timestamptz;

-- Existing accounts stay usable without re-verifying.
update public.profiles
set email_verified_at = coalesce(email_verified_at, now())
where email_verified_at is null;

create table if not exists public.email_verification_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  last_sent_at timestamptz not null default now(),
  sends_in_window integer not null default 1,
  window_started_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.email_verification_codes enable row level security;
-- No policies: only the service role (server API) can read/write.

create or replace function public.protect_email_verified_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.email_verified_at is distinct from old.email_verified_at then
    if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
      new.email_verified_at := old.email_verified_at;
    end if;
  elsif tg_op = 'INSERT' and new.email_verified_at is not null then
    if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
      new.email_verified_at := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_email_verified_at on public.profiles;
create trigger protect_email_verified_at
  before insert or update on public.profiles
  for each row execute function public.protect_email_verified_at();