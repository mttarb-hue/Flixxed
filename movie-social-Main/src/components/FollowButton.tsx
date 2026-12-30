"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import ConfirmDialog from "@/components/ConfirmDialog";
import { followButtonLabel, type FollowRelation } from "@/lib/follows";
import { cancelFollowRequest, sendFollowRequest } from "@/lib/followRequests";
import { notifyNewFollow } from "@/lib/newFollowNotification";

interface FollowButtonProps {
  currentUserId?: string | null;
  targetId: string;
  relation: FollowRelation;
  targetIsPrivate?: boolean;
  onChanged?: (next: FollowRelation) => void;
  size?: "sm" | "md";
}

export default function FollowButton({
  currentUserId,
  targetId,
  relation,
  targetIsPrivate = false,
  onChanged,
  size = "sm",
}: FollowButtonProps) {
  const supabase = createClient();
  const [confirmUnfollow, setConfirmUnfollow] = useState(false);
  const [confirmCancelRequest, setConfirmCancelRequest] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!currentUserId || relation === "self") return null;

  async function follow() {
    if (!currentUserId) return;
    setBusy(true);
    try {
      const { data: me } = await supabase
        .from("profiles")
        .select("display_name, username")
        .eq("id", currentUserId)
        .maybeSingle();
      if (targetIsPrivate) {
        await sendFollowRequest(supabase, currentUserId, targetId, me);
        onChanged?.("requested");
      } else {
        const { error } = await supabase.from("follows").insert({
          follower_id: currentUserId,
          following_id: targetId,
        });
        if (error) throw error;
        await notifyNewFollow(supabase, currentUserId, targetId, me);
        const next: FollowRelation = relation === "follow_back" ? "friends" : "following";
        onChanged?.(next);
      }
    } catch {
      // leave button state unchanged on failure
    } finally {
      setBusy(false);
    }
  }

  async function unfollow() {
    if (!currentUserId) return;
    setBusy(true);
    await supabase
      .from("follows")
      .delete()
      .eq("follower_id", currentUserId)
      .eq("following_id", targetId);
    const next: FollowRelation = relation === "friends" ? "follow_back" : "follow";
    onChanged?.(next);
    setConfirmUnfollow(false);
    setBusy(false);
  }

  async function cancelRequest() {
    if (!currentUserId) return;
    setBusy(true);
    try {
      await cancelFollowRequest(supabase, currentUserId, targetId);
      onChanged?.("follow");
    } finally {
      setConfirmCancelRequest(false);
      setBusy(false);
    }
  }

  const label = followButtonLabel(relation);
  const sizeClass = size === "md" ? "text-sm px-5 py-[0.6rem] min-w-[7.75rem]" : "text-xs px-3 py-1.5";

  const className =
    relation === "friends"
      ? `rounded-md bg-[#3a3f4b] text-[#d0d0d0] border border-[#4a5060] ${sizeClass}`
      : relation === "following" || relation === "requested"
        ? `btn-outline-gold ${sizeClass}`
        : `btn-gold ${sizeClass}`;

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (relation === "requested") setConfirmCancelRequest(true);
          else if (relation === "friends" || relation === "following") setConfirmUnfollow(true);
          else void follow();
        }}
        className={className}
      >
        {label}
      </button>
      {confirmUnfollow && (
        <ConfirmDialog
          title="Are you sure?"
          message="Do you want to unfollow this person?"
          confirmLabel="Unfollow"
          onCancel={() => setConfirmUnfollow(false)}
          onConfirm={() => void unfollow()}
        />
      )}
      {confirmCancelRequest && (
        <ConfirmDialog
          title="Cancel request?"
          message="Withdraw your follow request?"
          confirmLabel="Cancel request"
          onCancel={() => setConfirmCancelRequest(false)}
          onConfirm={() => void cancelRequest()}
        />
      )}
    </>
  );
}