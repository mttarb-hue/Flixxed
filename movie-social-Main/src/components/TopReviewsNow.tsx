"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { posterUrl } from "@/lib/tmdb";
import { displayName } from "@/lib/profile";
import { ReviewSpoilerPreview } from "@/components/ReviewSpoilerBody";
import { formatPostedAt } from "@/lib/formatPostedAt";

interface TopReview {
  id: string;
  title: string;
  poster_path: string | null;
  body: string | null;
  contains_spoilers?: boolean | null;
  rating: number | null;
  likeCount: number;
  replyCount: number;
  created_at?: string;
  author: { username: string | null; display_name: string | null } | null;
  href: string;
}

export default function TopReviewsNow() {
  const [reviews, setReviews] = useState<TopReview[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetch("/api/reviews/top")
      .then((res) => res.json())
      .then((data) => setReviews(data.reviews || []))
      .catch(() => setReviews([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <section className="mt-14">
        <h2 className="text-xl font-semibold flex items-center gap-2 mb-5">
          <span className="w-1 h-5 bg-[var(--gold)] rounded-full" />
          Top reviews right now
        </h2>
        <p className="text-sm text-[var(--text-muted)]">Loading reviews…</p>
      </section>
    );
  }

  if (reviews.length === 0) {
    return (
      <section className="mt-14">
        <h2 className="text-xl font-semibold flex items-center gap-2 mb-5">
          <span className="w-1 h-5 bg-[var(--gold)] rounded-full" />
          Top reviews right now
        </h2>
        <p className="text-sm text-[var(--text-muted)]">No reviews yet. Be the first to write one.</p>
      </section>
    );
  }

  return (
    <section className="mt-14">
      <h2 className="text-xl font-semibold flex items-center gap-2 mb-5">
        <span className="w-1 h-5 bg-[var(--gold)] rounded-full" />
        Top reviews right now
      </h2>
      <div className="space-y-3">
        {reviews.map((review) => (
          <Link
            key={review.id}
            href={review.href}
            className="review-card-link cinema-card p-4 flex gap-4 items-start border border-[var(--border)] transition-all hover:border-[var(--gold)] hover:shadow-[0_0_0_1px_var(--gold),0_0_18px_rgba(212,175,55,0.2)]"
          >
            <div className="w-12 h-16 rounded bg-[var(--bg-elevated)] overflow-hidden flex-shrink-0">
              {review.poster_path ? (
                <img
                  src={posterUrl(review.poster_path, "w185") || ""}
                  alt=""
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[10px] text-[var(--text-muted)] px-1 text-center">
                  No poster
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="review-card-title text-sm font-semibold truncate">{review.title}</p>
              <p className="text-xs text-[var(--text-muted)] mb-1">
                {displayName(review.author)}
                {review.rating != null && <span className="text-gold"> · ★ {Number(review.rating).toFixed(1)}</span>}
              </p>
              <ReviewSpoilerPreview body={review.body} containsSpoilers={review.contains_spoilers} />
              <p className="text-xs text-[var(--text-muted)] mt-2">
                {review.created_at && (
                  <>
                    <time dateTime={review.created_at}>{formatPostedAt(review.created_at)}</time>
                    {" · "}
                  </>
                )}
                {review.likeCount} {review.likeCount === 1 ? "like" : "likes"}
                {review.replyCount > 0 && ` · ${review.replyCount} ${review.replyCount === 1 ? "reply" : "replies"}`}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}