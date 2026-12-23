-- Emoji reactions on DMs and community chat / admin posts

create table if not exists public.chat_reactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  emoji text not null,
  message_id uuid references public.messages (id) on delete cascade,
  community_post_id uuid references public.community_posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint chat_reactions_emoji_check check (emoji in ('heart', 'cry', 'skull', 'sad', 'mad')),
  constraint chat_reactions_target_check check (
    (message_id is not null and community_post_id is null)
    or (message_id is null and community_post_id is not null)
  )
);

create unique index if not exists chat_reactions_user_message_idx
  on public.chat_reactions (user_id, message_id)
  where message_id is not null;

create unique index if not exists chat_reactions_user_post_idx
  on public.chat_reactions (user_id, community_post_id)
  where community_post_id is not null;

create index if not exists chat_reactions_message_id_idx
  on public.chat_reactions (message_id);

create index if not exists chat_reactions_community_post_id_idx
  on public.chat_reactions (community_post_id);

alter table public.chat_reactions enable row level security;

grant select, insert, update, delete on public.chat_reactions to authenticated;

drop policy if exists "chat_reactions_select" on public.chat_reactions;
create policy "chat_reactions_select" on public.chat_reactions
  for select using (
    (
      message_id is not null
      and exists (
        select 1
        from public.messages m
        join public.conversation_participants cp on cp.conversation_id = m.conversation_id
        where m.id = chat_reactions.message_id
          and cp.user_id = auth.uid()
      )
    )
    or (
      community_post_id is not null
      and exists (
        select 1
        from public.community_posts p
        where p.id = chat_reactions.community_post_id
      )
    )
  );

drop policy if exists "chat_reactions_insert" on public.chat_reactions;
create policy "chat_reactions_insert" on public.chat_reactions
  for insert with check (
    auth.uid() = user_id
    and (
      (
        message_id is not null
        and exists (
          select 1
          from public.messages m
          join public.conversation_participants cp on cp.conversation_id = m.conversation_id
          where m.id = chat_reactions.message_id
            and cp.user_id = auth.uid()
            and m.sender_id <> auth.uid()
        )
      )
      or (
        community_post_id is not null
        and exists (
          select 1
          from public.community_posts p
          join public.community_members m
            on m.community_id = p.community_id
           and m.user_id = auth.uid()
           and m.status = 'active'
          where p.id = chat_reactions.community_post_id
            and p.user_id <> auth.uid()
        )
      )
    )
  );

drop policy if exists "chat_reactions_update" on public.chat_reactions;
create policy "chat_reactions_update" on public.chat_reactions
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "chat_reactions_delete" on public.chat_reactions;
create policy "chat_reactions_delete" on public.chat_reactions
  for delete using (auth.uid() = user_id);

-- Realtime (safe to re-run)
alter table public.chat_reactions replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'chat_reactions'
  ) then
    alter publication supabase_realtime add table public.chat_reactions;
  end if;
end $$;