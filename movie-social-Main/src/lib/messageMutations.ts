import type { SupabaseClient } from "@supabase/supabase-js";
import { CHAT_EDIT_WINDOW_MS } from "@/lib/chatEdit";

function withinWindow(createdAt: string) {
  const created = new Date(createdAt).getTime();
  return !Number.isNaN(created) && Date.now() - created <= CHAT_EDIT_WINDOW_MS;
}

function rpcMissing(message: string | undefined) {
  if (!message) return false;
  return (
    message.includes("edit_direct_message") ||
    message.includes("delete_direct_message") ||
    message.includes("edit_community_chat_message") ||
    message.includes("delete_community_chat_message") ||
    message.includes("Could not find the function")
  );
}

export async function editCommunityChatMessage(
  supabase: SupabaseClient,
  postId: string,
  body: string,
  userId: string
) {
  const trimmed = body.trim();
  const { error: rpcError } = await supabase.rpc("edit_community_chat_message", {
    p_post_id: postId,
    p_body: trimmed,
  });
  if (!rpcError) return null;
  if (!rpcMissing(rpcError.message)) return rpcError.message;

  const { data: row } = await supabase
    .from("community_posts")
    .select("created_at, title, user_id")
    .eq("id", postId)
    .maybeSingle();
  if (!row || row.title !== "chat" || row.user_id !== userId) {
    return "Chat message not found";
  }
  if (!withinWindow(row.created_at)) return "Edit window expired";

  const { error } = await supabase
    .from("community_posts")
    .update({ body: trimmed, edited_at: new Date().toISOString() })
    .eq("id", postId)
    .eq("user_id", userId)
    .eq("title", "chat");
  return error?.message || null;
}

export async function deleteCommunityChatMessage(supabase: SupabaseClient, postId: string, userId: string) {
  const { error: rpcError } = await supabase.rpc("delete_community_chat_message", {
    p_post_id: postId,
  });
  if (!rpcError) return null;
  if (!rpcMissing(rpcError.message)) return rpcError.message;

  const { data: row } = await supabase
    .from("community_posts")
    .select("created_at, title, user_id")
    .eq("id", postId)
    .maybeSingle();
  if (!row || row.title !== "chat" || row.user_id !== userId) {
    return "Chat message not found";
  }
  if (!withinWindow(row.created_at)) return "Delete window expired";

  const { error } = await supabase.from("community_posts").delete().eq("id", postId).eq("user_id", userId);
  return error?.message || null;
}

export async function editDirectMessage(supabase: SupabaseClient, messageId: string, body: string, userId: string) {
  const trimmed = body.trim();
  const { error: rpcError } = await supabase.rpc("edit_direct_message", {
    p_message_id: messageId,
    p_body: trimmed,
  });
  if (!rpcError) return null;
  if (!rpcMissing(rpcError.message)) return rpcError.message;

  const { data: row } = await supabase
    .from("messages")
    .select("created_at, sender_id")
    .eq("id", messageId)
    .maybeSingle();
  if (!row || row.sender_id !== userId) return "Message not found";
  if (!withinWindow(row.created_at)) return "Edit window expired";

  const { error } = await supabase
    .from("messages")
    .update({ body: trimmed, edited_at: new Date().toISOString() })
    .eq("id", messageId)
    .eq("sender_id", userId);
  return error?.message || null;
}

export async function deleteDirectMessage(supabase: SupabaseClient, messageId: string, userId: string) {
  const { error: rpcError } = await supabase.rpc("delete_direct_message", {
    p_message_id: messageId,
  });
  if (!rpcError) return null;
  if (!rpcMissing(rpcError.message)) return rpcError.message;

  const { data: row } = await supabase
    .from("messages")
    .select("created_at, sender_id")
    .eq("id", messageId)
    .maybeSingle();
  if (!row || row.sender_id !== userId) return "Message not found";
  if (!withinWindow(row.created_at)) return "Delete window expired";

  const { error } = await supabase.from("messages").delete().eq("id", messageId).eq("sender_id", userId);
  return error?.message || null;
}