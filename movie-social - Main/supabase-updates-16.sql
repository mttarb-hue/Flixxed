-- ============================================================
-- 10-minute message edit/delete, DM & review reports
-- Run in Supabase SQL Editor after supabase-updates-15.sql. Safe to re-run.
-- ============================================================

alter table public.community_reports
  add column if not exists review_id uuid references public.reviews(id) on delete set null;

alter table public.community_reports
  add column if not exists message_id uuid references public.messages(id) on delete set null;

alter table public.community_reports
  add column if not exists conversation_id uuid references public.conversations(id) on delete set null;

alter table public.community_reports drop constraint if exists community_reports_kind_check;
alter table public.community_reports
  add constraint community_reports_kind_check
  check (kind in ('chat', 'post', 'dm', 'review'));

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
  if row.created_at < now() - interval '10 minutes' then
    raise exception 'Edit window expired';
  end if;

  update public.messages
  set body = trim(p_body), edited_at = now()
  where id = p_message_id
  returning * into row;

  return row;
end;
$$;

create or replace function public.delete_direct_message(p_message_id uuid)
returns void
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

  select * into row from public.messages where id = p_message_id;
  if row.id is null then
    raise exception 'Message not found';
  end if;
  if row.sender_id <> auth.uid() then
    raise exception 'You can only delete your own messages';
  end if;
  if row.created_at < now() - interval '10 minutes' then
    raise exception 'Delete window expired';
  end if;

  delete from public.messages where id = p_message_id;
end;
$$;

grant execute on function public.delete_direct_message(uuid) to authenticated;

drop policy if exists "messages_delete_own" on public.messages;
create policy "messages_delete_own" on public.messages
  for delete using (auth.uid() = sender_id);

grant delete on public.messages to authenticated;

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
  if row.created_at < now() - interval '10 minutes' then
    raise exception 'Edit window expired';
  end if;

  update public.community_posts
  set body = trim(p_body), edited_at = now()
  where id = p_post_id
  returning * into row;

  return row;
end;
$$;

create or replace function public.delete_community_chat_message(p_post_id uuid)
returns void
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

  select * into row from public.community_posts where id = p_post_id;
  if row.id is null or row.title <> 'chat' then
    raise exception 'Chat message not found';
  end if;
  if row.user_id <> auth.uid() then
    raise exception 'You can only delete your own messages';
  end if;
  if row.created_at < now() - interval '10 minutes' then
    raise exception 'Delete window expired';
  end if;

  delete from public.community_posts where id = p_post_id;
end;
$$;

grant execute on function public.delete_community_chat_message(uuid) to authenticated;

notify pgrst, 'reload schema';