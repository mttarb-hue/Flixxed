-- Store reaction keys (not raw emoji) so counts persist reliably across clients.

alter table public.chat_reactions drop constraint if exists chat_reactions_emoji_check;

update public.chat_reactions set emoji = 'heart' where emoji in ('❤', '❤️', 'heart');
update public.chat_reactions set emoji = 'cry' where emoji in ('😭', 'cry');
update public.chat_reactions set emoji = 'skull' where emoji in ('💀', 'skull');
update public.chat_reactions set emoji = 'sad' where emoji in ('😔', 'sad');
update public.chat_reactions set emoji = 'mad' where emoji in ('😤', 'mad');

alter table public.chat_reactions
  add constraint chat_reactions_emoji_check check (emoji in ('heart', 'cry', 'skull', 'sad', 'mad'));
   