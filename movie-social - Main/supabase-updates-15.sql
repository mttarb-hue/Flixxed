-- ============================================================
-- Message edit window, invite codes, presence, chat/review notifications support
-- Run in Supabase SQL Editor after supabase-updates-14.sql. Safe to re-run.
-- ============================================================

alter table public.messages
  add column if not exists edited_at timestamptz;

alter table public.community_posts
  add column if not exists edited_at timestamptz;

alter table public.communities
  add column if not exists invite_code text;

create unique index if not exists communities_invite_code_idx
  on public.communities (invite_code)
  where invite_code is not null;

create or replace function public.generate_community_invite_code()
returns text
language plpgsql
as $$
declare
  candidate text;
  tries int := 0;
begin
  loop
    candidate := lpad((floor(random() * 1000000))::int::text, 6, '0');
  exit when not exists (select 1 from public.communities c where c.invite_code = candidate);
    tries := tries + 1;
    if tries > 50 then
      raise exception 'Could not generate invite code';
    end if;
  end loop;
  return candidate;
end;
$$;

update public.communities
set invite_code = public.generate_community_invite_code()
where invite_code is null;

alter table public.communities
  alter column invite_code set not null;

create or replace function public.communities_set_invite_code()
returns trigger
language plpgsql
as $$
begin
  if new.invite_code is null or length(trim(new.invite_code)) = 0 then
    new.invite_code := public.generate_community_invite_code();
  end if;
  return new;
end;
$$;

drop trigger if exists communities_invite_code_trigger on public.communities;
create trigger communities_invite_code_trigger
  before insert on public.communities
  for each row execute function public.communities_set_invite_code();

create table if not exists public.user_presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  status text not null default 'offline' check (status in ('online', 'idle', 'offline')),
  last_seen timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_presence enable row level security;

drop policy if exists "presence_select" on public.user_presence;
create policy "presence_select" on public.user_presence
  for select using (auth.uid() is not null);

drop policy if exists "presence_upsert_self" on public.user_presence;
create policy "presence_upsert_self" on public.user_presence
  for insert with check (auth.uid() = user_id);
create policy "presence_update_self" on public.user_presence
  for update using (auth.uid() = user_id);

grant select, insert, update on public.user_presence to authenticated;

create or replace function public.edit_direct_message(p_message_id uuid, p_body text)
returns public.messages
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.messages;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if p_body is null or length(trim(p_body)) = 0 then
    raise exception 'Message cannot be empty';
  end if;

  select * into row from public.messages where id = p_message_id;
  if row.id is null then
    raise exception 'Message not found';
  end if;
  if row.sender_id <> auth.uid() then
    raise exception 'You can only edit your own messages';
  end if;
  if row.created_at < now() - interval '15 minutes' then
    raise exception 'Edit window expired';
  end if;

  update public.messages
  set body = trim(p_body), edited_at = now()
  where id = p_message_id
  returning * into row;

  return row;
end;
$$;

grant execute on function public.edit_direct_message(uuid, text) to authenticated;

drop policy if exists "messages_update_own" on public.messages;
create policy "messages_update_own" on public.messages
  for update using (auth.uid() = sender_id);

grant update on public.messages to authenticated;

create or replace function public.edit_community_chat_message(p_post_id uuid, p_body text)
returns public.community_posts
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.community_posts;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if p_body is null or length(trim(p_body)) = 0 then
    raise exception 'Message cannot be empty';
  end if;

  select * into row from public.community_posts where id = p_post_id;
  if row.id is null or row.title <> 'chat' then
    raise exception 'Chat message not found';
  end if;
  if row.user_id <> auth.uid() then
    raise exception 'You can only edit your own messages';
  end if;
  if row.created_at < now() - interval '15 minutes' then
    raise exception 'Edit window expired';
  end if;

  update public.community_posts
  set body = trim(p_body), edited_at = now()
  where id = p_post_id
  returning * into row;

  return row;
end;
$$;

grant execute on function public.edit_community_chat_message(uuid, text) to authenticated;

drop policy if exists "posts_update" on public.community_posts;
create policy "posts_update" on public.community_posts
  for update using (auth.uid() = user_id);

grant update on public.community_posts to authenticated;

create or replace function public.join_community_by_invite(p_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  comm public.communities;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if p_invite_code is null or length(trim(p_invite_code)) <> 6 then
    raise exception 'Enter a 6-digit invite code';
  end if;

  select * into comm from public.communities where invite_code = trim(p_invite_code);
  if comm.id is null then
    raise exception 'Invalid invite code';
  end if;

  insert into public.community_members (community_id, user_id, role, status)
  values (comm.id, auth.uid(), 'member', 'active')
  on conflict (community_id, user_id) do update
    set status = 'active';

  return comm.id;
end;
$$;

grant execute on function public.join_community_by_invite(text) to authenticated;

notify pgrst, 'reload schema';