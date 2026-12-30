import type { SupabaseClient } from "@supabase/supabase-js";
import { notifyUsers } from "@/lib/notifications";
import { displayName, profileHref } from "@/lib/profile";

export async function notifyNewFollow(
  supabase: SupabaseClient,
  followerId: string,
  followingId: string,
  followerProfile: { display_name?: string | null; username?: string | null } | null
) {
  const name = followerProfile ? displayName(followerProfile) : "Someone";
  await notifyUsers(supabase, [
    {
      user_id: followingId,
      actor_id: followerId,
      type: "follow",
      body: `${name} started following you.`,
      link: profileHref({ id: followerId, username: followerProfile?.username }),
    },
  ]);
}