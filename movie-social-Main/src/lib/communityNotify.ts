import type { SupabaseClient } from "@supabase/supabase-js";
import { shouldNotifyCommunityMember, type CommunityNotifyEvent } from "@/lib/communityNotificationPref";
import { notifyUsers } from "@/lib/notifications";

export async function notifyCommunityMembers(
  supabase: SupabaseClient,
  opts: {
    communityId: string;
    actorId: string;
    event: CommunityNotifyEvent;
    body: string;
    link: string;
    replyTargetUserId?: string | null;
    excludeUserIds?: string[];
  }
) {
  const excluded = new Set(opts.excludeUserIds || []);
  const { data: members, error } = await supabase
    .from("community_members")
    .select("user_id, notification_pref")
    .eq("community_id", opts.communityId)
    .eq("status", "active");

  if (error || !members?.length) return;

  const rows = members
    .filter((m) => m.user_id && m.user_id !== opts.actorId && !excluded.has(m.user_id))
    .filter((m) =>
      shouldNotifyCommunityMember(m.notification_pref, opts.event, {
        isReplyToMember: opts.replyTargetUserId === m.user_id,
      })
    )
    .map((m) => ({
      user_id: m.user_id,
      actor_id: opts.actorId,
      community_id: opts.communityId,
      type:
        opts.event === "post"
          ? "community_post"
          : opts.event === "chat"
            ? "community_chat"
            : "community_chat_reply",
      body: opts.body,
      link: opts.link,
    }));

  await notifyUsers(supabase, rows);
}