-- ============================================================
-- Fix DM send: bypass fragile message INSERT policies
-- Run this entire file in Supabase SQL Editor. Safe to re-run.
-- ============================================================

update public.conversations
set status = 'accepted'
where requested_by is null
   or status is null;

-- Drop every policy on messages, then recreate simple ones
do $$
declare
  r record;
begin
  for r in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'messages'
  loop
    execute format('drop policy if exists %I on public.messages', r.policyname);
  end loop;
end $$;

alter table public.messages enable row level security;

create policy "messages_select" on public.messages
  for select using (
    exists (
      select 1
      from public.conversation_participants cp
      where cp.conversation_id = messages.conversation_id
        and cp.user_id = auth.uid()
    )
  );

create policy "messages_insert" on public.messages
  for insert with check (
    auth.uid() = sender_id
    and exists (
      select 1
      from public.conversation_participants cp
      where cp.conversation_id = messages.conversation_id
        and cp.user_id = auth.uid()
    )
  );

grant select, insert on public.messages to authenticated;

-- Send a message as the signed-in user
create or replace function public.send_direct_message(p_conversation_id uuid, p_body text)
returns public.messages
language plpgsql
security definer
set search_path = public
as $$
declare
  new_row public.messages;
  convo public.conversations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  if p_body is null or length(trim(p_body)) = 0 then
    raise exception 'Message cannot be empty';
  end if;

  select * into convo
  from public.conversations
  where id = p_conversation_id;

  if convo.id is null then
    raise exception 'Conversation not found';
  end if;

  if not exists (
    select 1
    from public.conversation_participants
    where conversation_id = p_conversation_id
      and user_id = auth.uid()
  ) then
    raise exception 'You are not in this conversation';
  end if;

  if coalesce(convo.status, 'accepted') = 'declined' then
    raise exception 'This request was declined';
  end if;

  if coalesce(convo.status, 'accepted') = 'pending'
     and convo.requested_by is not null
     and convo.requested_by <> auth.uid() then
    raise exception 'Accept this request before you reply';
  end if;

  insert into public.messages (conversation_id, sender_id, body)
  values (p_conversation_id, auth.uid(), trim(p_body))
  returning * into new_row;

  return new_row;
end;
$$;

-- Start a DM request, add both people, and send the first message
create or replace function public.start_direct_message(p_other_user uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid := gen_random_uuid();
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  if p_other_user is null or p_other_user = auth.uid() then
    raise exception 'Pick someone else to message';
  end if;

  if p_body is null or length(trim(p_body)) = 0 then
    raise exception 'Message cannot be empty';
  end if;

  insert into public.conversations (id, status, requested_by)
  values (new_id, 'pending', auth.uid());

  insert into public.conversation_participants (conversation_id, user_id)
  values
    (new_id, auth.uid()),
    (new_id, p_other_user);

  insert into public.messages (conversation_id, sender_id, body)
  values (new_id, auth.uid(), trim(p_body));

  return new_id;
end;
$$;

grant execute on function public.send_direct_message(uuid, text) to authenticated;
grant execute on function public.start_direct_message(uuid, text) to authenticated;

notify pgrst, 'reload schema';
