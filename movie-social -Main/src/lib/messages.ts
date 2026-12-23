import type { SupabaseClient } from "@supabase/supabase-js";

export const MESSAGES_READ_EVENT = "flixxed:messages-read";

export function emitMessagesRead() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(MESSAGES_READ_EVENT));
  }
}

export async function getConversationIds(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("user_id", userId);
  return (data || []).map((row: { conversation_id: string }) => row.conversation_id);
}

export async function countUnreadMessages(
  supabase: SupabaseClient,
  userId: string,
  conversationIds?: string[]
) {
  const ids = conversationIds ?? (await getConversationIds(supabase, userId));
  if (ids.length === 0) return 0;

  const { count, error } = await supabase
    .from("messages")
    .select("*", { count: "exact", head: true })
    .in("conversation_id", ids)
    .neq("sender_id", userId)
    .is("read_at", null);

  return error ? 0 : count || 0;
}

export async function unreadCountsByConversation(
  supabase: SupabaseClient,
  userId: string,
  conversationIds: string[]
) {
  const counts: Record<string, number> = {};
  if (conversationIds.length === 0) return counts;

  const { data } = await supabase
    .from("messages")
    .select("conversation_id")
    .in("conversation_id", conversationIds)
    .neq("sender_id", userId)
    .is("read_at", null);

  (data || []).forEach((row: { conversation_id: string }) => {
    counts[row.conversation_id] = (counts[row.conversation_id] || 0) + 1;
  });
  return counts;
}

export async function markConversationRead(
  supabase: SupabaseClient,
  conversationId: string,
  userId?: string
) {
  const rpc = await supabase.rpc("mark_conversation_read", { p_conversation_id: conversationId });
  let marked = !rpc.error;

  if (userId) {
    const now = new Date().toISOString();
    const update = await supabase
      .from("messages")
      .update({ read_at: now })
      .eq("conversation_id", conversationId)
      .neq("sender_id", userId)
      .is("read_at", null);
    if (!update.error) marked = true;
  }

  emitMessagesRead();
  return marked;
}

export async function markMessagesDelivered(supabase: SupabaseClient) {
  await supabase.rpc("mark_messages_delivered");
}

export async function unreadMessageGroups(supabase: SupabaseClient, userId: string) {
  const ids = await getConversationIds(supabase, userId);
  if (ids.length === 0) return [];

  const { data: messages } = await supabase
    .from("messages")
    .select("conversation_id, sender_id")
    .in("conversation_id", ids)
    .neq("sender_id", userId)
    .is("read_at", null);

  const counts: Record<string, number> = {};
  (messages || []).forEach((row: { conversation_id: string }) => {
    counts[row.conversation_id] = (counts[row.conversation_id] || 0) + 1;
  });

  const conversationIds = Object.keys(counts);
  if (conversationIds.length === 0) return [];

  const { data: parts } = await supabase
    .from("conversation_participants")
    .select("conversation_id, user_id, profiles:user_id(id, username, display_name, avatar_url)")
    .in("conversation_id", conversationIds);

  return conversationIds.map((conversationId) => {
    const other = (parts || []).find(
      (part: any) => part.conversation_id === conversationId && part.user_id !== userId
    );
    const profile = Array.isArray(other?.profiles) ? other.profiles[0] : other?.profiles;
    return {
      conversationId,
      count: counts[conversationId],
      profile: profile || null,
    };
  });
}
