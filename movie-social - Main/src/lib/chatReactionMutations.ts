import type { SupabaseClient } from "@supabase/supabase-js";
import { chatReactionFromStored, chatReactionKey, type ChatReactionEmoji } from "@/lib/chatReactions";

function reactionsMissing(message: string | undefined) {
  if (!message) return false;
  return message.includes("chat_reactions") || message.includes("Could not find the table");
}

export async function fetchDmReactions(supabase: SupabaseClient, messageIds: string[]) {
  if (messageIds.length === 0) return { rows: [], missing: false as const };
  const { data, error } = await supabase
    .from("chat_reactions")
    .select("id, user_id, emoji, message_id, community_post_id")
    .in("message_id", messageIds);
  if (error) {
    return { rows: [], missing: reactionsMissing(error.message) };
  }
  return { rows: data || [], missing: false as const };
}

export async function fetchCommunityPostReactions(supabase: SupabaseClient, postIds: string[]) {
  if (postIds.length === 0) return { rows: [], missing: false as const };
  const { data, error } = await supabase
    .from("chat_reactions")
    .select("id, user_id, emoji, message_id, community_post_id")
    .in("community_post_id", postIds);
  if (error) {
    return { rows: [], missing: reactionsMissing(error.message) };
  }
  return { rows: data || [], missing: false as const };
}

async function toggleReaction(
  supabase: SupabaseClient,
  userId: string,
  emoji: ChatReactionEmoji,
  field: "message_id" | "community_post_id",
  targetId: string
) {
  const storedKey = chatReactionKey(emoji);
  const filter =
    field === "message_id"
      ? { user_id: userId, message_id: targetId }
      : { user_id: userId, community_post_id: targetId };

  const { data: existing, error: readError } = await supabase
    .from("chat_reactions")
    .select("id, emoji")
    .match(filter)
    .maybeSingle();
  if (readError) return reactionsMissing(readError.message) ? "missing" : readError.message;

  const existingEmoji = existing ? chatReactionFromStored(existing.emoji) : null;

  if (existingEmoji === emoji) {
    const { error } = await supabase.from("chat_reactions").delete().eq("id", existing!.id);
    return error ? (reactionsMissing(error.message) ? "missing" : error.message) : null;
  }
  if (existing) {
    const { error } = await supabase.from("chat_reactions").update({ emoji: storedKey }).eq("id", existing.id);
    return error ? (reactionsMissing(error.message) ? "missing" : error.message) : null;
  }
  const insert =
    field === "message_id"
      ? { user_id: userId, message_id: targetId, emoji: storedKey }
      : { user_id: userId, community_post_id: targetId, emoji: storedKey };
  const { error } = await supabase.from("chat_reactions").insert(insert);
  return error ? (reactionsMissing(error.message) ? "missing" : error.message) : null;
}

export async function toggleDmReaction(
  supabase: SupabaseClient,
  userId: string,
  messageId: string,
  emoji: ChatReactionEmoji
) {
  return toggleReaction(supabase, userId, emoji, "message_id", messageId);
}

export async function toggleCommunityPostReaction(
  supabase: SupabaseClient,
  userId: string,
  postId: string,
  emoji: ChatReactionEmoji
) {
  return toggleReaction(supabase, userId, emoji, "community_post_id", postId);
}