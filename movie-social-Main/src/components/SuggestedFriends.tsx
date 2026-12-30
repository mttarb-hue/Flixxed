"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import FollowButton from "@/components/FollowButton";
import { displayName, profileHref } from "@/lib/profile";
import type { FollowRelation } from "@/lib/follows";

type Suggestion = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  is_private: boolean | null;
  score: number;
  relation: FollowRelation;
};

export default function SuggestedFriends({ userId }: { userId: string }) {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/friends/suggested")
      .then((res) => (res.ok ? res.json() : { suggestions: [] }))
      .then((data) => {
        if (!cancelled) setItems(data.suggestions || []);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  function updateRelation(id: string, relation: FollowRelation) {
    setItems((current) =>
      current.map((row) => (row.id === id ? { ...row, relation } : row)).filter((row) => row.relation !== "following" && row.relation !== "friends" && row.relation !== "requested")
    );
  }

  if (loading) {
    return (
      <section className="mb-14">
        <h2 className="text-xl font-semibold flex items-center gap-2 mb-5">
          <span className="w-1 h-5 bg-[var(--gold)] rounded-full shrink-0" />
          Suggested friends
        </h2>
        <p className="text-sm text-[var(--text-muted)]">Finding people with similar taste…</p>
      </section>
    );
  }

  if (items.length === 0) return null;

  return (
    <section className="mb-14">
      <h2 className="text-xl font-semibold flex items-center gap-2 mb-2">
        <span className="w-1 h-5 bg-[var(--gold)] rounded-full shrink-0" />
        Suggested friends
      </h2>
      <p className="text-sm text-[var(--text-secondary)] mb-5">
        Based on titles you share in favourites, likes, recent watches, and collections (each title counts once).
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((person) => (
          <div key={person.id} className="cinema-card p-4 flex items-center gap-3">
            <Link href={profileHref(person)} className="shrink-0">
              <Avatar url={person.avatar_url} name={displayName(person)} size={44} />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={profileHref(person)} className="font-medium text-sm truncate block hover:text-gold">
                {displayName(person)}
              </Link>
              {person.username && (
                <p className="text-xs text-[var(--text-muted)] truncate">@{person.username}</p>
              )}
              <p className="text-xs text-[var(--text-muted)] mt-0.5">{person.score} titles in common</p>
            </div>
            <FollowButton
              currentUserId={userId}
              targetId={person.id}
              relation={person.relation}
              targetIsPrivate={!!person.is_private}
              onChanged={(next) => updateRelation(person.id, next)}
            />
          </div>
        ))}
      </div>
    </section>
  );
}