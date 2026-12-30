export type CommunityNotificationPref =
  | "all"
  | "posts_only"
  | "chats_only"
  | "chat_replies_only"
  | "none";

export const COMMUNITY_NOTIFICATION_OPTIONS: {
  value: CommunityNotificationPref;
  label: string;
  description: string;
}[] = [
  {
    value: "all",
    label: "All notifications",
    description: "Community posts, live chat, and replies to your messages",
  },
  {
    value: "posts_only",
    label: "Only posts",
    description: "Announcements and posts from admins only",
  },
  {
    value: "chats_only",
    label: "Only chats",
    description: "New live chat messages and replies (not posts)",
  },
  {
    value: "chat_replies_only",
    label: "Only replies to my chats",
    description: "When someone replies directly to your live chat message",
  },
  {
    value: "none",
    label: "No notifications",
    description: "Nothing from this community in your notification bell (including @ mentions)",
  },
];

export const COMMUNITY_MENTION_HINT =
  "Unless you select no notifications, all @s will be directed to your notification box.";

export function shouldNotifyCommunityMentions(
  pref: CommunityNotificationPref | string | null | undefined
): boolean {
  return (pref || "all") !== "none";
}

export type CommunityNotifyEvent = "post" | "chat" | "chat_reply";

import type { SupabaseClient } from "@supabase/supabase-js";

export async function updateCommunityMemberNotificationPref(
  supabase: SupabaseClient,
  communityId: string,
  userId: string,
  notificationPref: CommunityNotificationPref
): Promise<string | null> {
  const { error } = await supabase
    .from("community_members")
    .update({ notification_pref: notificationPref })
    .eq("community_id", communityId)
    .eq("user_id", userId);
  if (!error) return null;
  if (error.message.includes("notification_pref")) return null;
  return error.message;
}

export function shouldNotifyCommunityMember(
  pref: CommunityNotificationPref | string | null | undefined,
  event: CommunityNotifyEvent,
  opts?: { isReplyToMember?: boolean }
): boolean {
  const level = (pref || "all") as CommunityNotificationPref;
  if (level === "none") return false;
  if (level === "all") return true;
  if (event === "post") return level === "posts_only";
  if (event === "chat") return level === "chats_only";
  if (event === "chat_reply") {
    if (level === "chats_only") return true;
    if (level === "chat_replies_only") return !!opts?.isReplyToMember;
  }
  return false;
}