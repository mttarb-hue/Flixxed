"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import Avatar from "@/components/Avatar";
import { displayName, profileHref } from "@/lib/profile";
import FollowButton from "@/components/FollowButton";
import { getFollowRelation, type FollowRelation } from "@/lib/follows";

interface PreviewProfile {
  id: string;
  username?: string | null;
  display_name?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  is_private?: boolean | null;
}

interface UserPreviewProps {
  profile: PreviewProfile;
  currentUserId?: string | null;
  size?: number;
  showName?: boolean;
  /** Shown beside the display name (e.g. review star rating). */
  ratingSlot?: ReactNode;
  /** Shown under the name row (e.g. posted date). */
  footer?: ReactNode;
}

export default function UserPreview({
  profile,
  currentUserId,
  size = 36,
  showName = true,
  ratingSlot,
  footer,
}: UserPreviewProps) {
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followsYou, setFollowsYou] = useState(false);
  const [pendingRequest, setPendingRequest] = useState(false);
  const isSelf = currentUserId === profile.id;

  useEffect(() => {
    if (!open || !currentUserId || isSelf) return;
    supabase
      .from("follows")
      .select("follower_id")
      .eq("follower_id", currentUserId)
      .eq("following_id", profile.id)
      .maybeSingle()
      .then(({ data }) => setIsFollowing(!!data));
    supabase
      .from("follows")
      .select("follower_id")
      .eq("follower_id", profile.id)
      .eq("following_id", currentUserId)
      .maybeSingle()
      .then(({ data }) => setFollowsYou(!!data));
    supabase
      .from("follow_requests")
      .select("target_id")
      .eq("requester_id", currentUserId)
      .eq("target_id", profile.id)
      .maybeSingle()
      .then(({ data }) => setPendingRequest(!!data));
  }, [open, currentUserId, isSelf, profile.id]);

  const relation: FollowRelation = getFollowRelation(
    currentUserId,
    profile.id,
    new Set(isFollowing ? [profile.id] : []),
    new Set(followsYou ? [profile.id] : []),
    new Set(pendingRequest ? [profile.id] : [])
  );

  const stackedMeta = !!ratingSlot || !!footer;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex text-left hover:opacity-90 min-w-0 ${
          stackedMeta ? "items-start gap-2.5" : "items-center gap-3"
        }`}
      >
        <Avatar url={profile.avatar_url} name={displayName(profile)} size={size} />
        {stackedMeta ? (
          <div className="min-w-0 flex flex-col items-start gap-px">
            {(showName || ratingSlot) && (
              <div className="flex items-center gap-2 min-w-0 flex-wrap leading-tight">
                {showName && (
                  <span className="text-sm font-medium truncate">{displayName(profile)}</span>
                )}
                {ratingSlot}
              </div>
            )}
            {footer}
          </div>
        ) : (
          showName && <span className="text-sm font-medium">{displayName(profile)}</span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="cinema-card p-6 w-full max-w-sm text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center mb-3">
              <Avatar url={profile.avatar_url} name={displayName(profile)} size={72} />
            </div>
            <h3 className="text-lg font-semibold">{displayName(profile)}</h3>
            {profile.username && (
              <p className="text-sm text-[var(--text-muted)] mb-2">@{profile.username}</p>
            )}
            {profile.is_private && !isSelf && !isFollowing ? (
              <p className="text-sm text-[var(--text-secondary)] mb-4">
                This account is private. Send a follow request to see their profile.
              </p>
            ) : (
              profile.bio && (
                <p className="text-sm text-[var(--text-secondary)] mb-4 whitespace-pre-wrap">{profile.bio}</p>
              )
            )}

            <div className="flex flex-col gap-2">
              {!isSelf && currentUserId && (
                <>
                  <FollowButton
                    currentUserId={currentUserId}
                    targetId={profile.id}
                    targetIsPrivate={!!profile.is_private}
                    relation={relation}
                    size="md"
                    onChanged={(next) => {
                      setPendingRequest(next === "requested");
                      setIsFollowing(next === "following" || next === "friends");
                    }}
                  />
                  <Link
                    href={`/messages?to=${profile.id}`}
                    className="btn-outline-gold text-sm"
                    onClick={() => setOpen(false)}
                  >
                    Message
                  </Link>
                </>
              )}
              {!currentUserId && !isSelf && (
                <Link href="/auth" className="btn-gold text-sm">Sign in to follow or message</Link>
              )}
              <Link
                href={profileHref(profile)}
                className="text-sm text-gold hover:underline mt-1"
                onClick={() => setOpen(false)}
              >
                View profile
              </Link>
              <button
                onClick={() => setOpen(false)}
                className="text-xs text-[var(--text-muted)] hover:text-gold mt-1"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
