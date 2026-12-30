"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import StarRating from "@/components/StarRating";
import UserPreview from "@/components/UserPreview";
import ConfirmDialog from "@/components/ConfirmDialog";
import ReviewHelpfulness from "@/components/ReviewHelpfulness";
import ReportModal from "@/components/ReportModal";
import { displayName, reportUsername } from "@/lib/profile";
import { ensureDefaultCollections, LIKES_COLLECTION_SLUG, slugifyCollectionName } from "@/lib/collections";
import { sortReviewsByRank, type HelpfulnessVote } from "@/lib/reviewEngagement";
import ContentRatingBadge from "@/components/ContentRatingBadge";
import { notifyUsers } from "@/lib/notifications";
import type { WatchProvidersPayload } from "@/lib/tmdb";
import StreamingPlatforms from "@/components/StreamingPlatforms";
import ReviewSpoilerBody from "@/components/ReviewSpoilerBody";
import { formatPostedAt } from "@/lib/formatPostedAt";
import { mediaTypeLabel } from "@/lib/mediaTypeLabel";

interface Props {
  id: string;
  type: string;
  title: string;
  year: string;
  overview: string;
  poster: string | null;
  tmdbRating: string | null;
  genres?: string;
  releaseDates?: unknown;
  contentRatings?: unknown;
  watchProviders?: WatchProvidersPayload | null;
}

interface Collection {
  id: string;
  name: string;
  slug?: string;
  can_delete: boolean;
}

export default function TitleClient({
  id,
  type,
  title,
  year,
  overview,
  poster,
  tmdbRating,
  genres = "",
  releaseDates,
  contentRatings,
  watchProviders = null,
}: Props) {
  const supabase = createClient();
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  const [reviewContainsSpoilers, setReviewContainsSpoilers] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const [reviews, setReviews] = useState<any[]>([]);
  const [repliesByReview, setRepliesByReview] = useState<Record<string, any[]>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyOpen, setReplyOpen] = useState<Record<string, boolean>>({});
  const [confirmDeleteReview, setConfirmDeleteReview] = useState<string | null>(null);
  const [reportReview, setReportReview] = useState<any>(null);
  const [confirmDeleteReply, setConfirmDeleteReply] = useState<string | null>(null);
  const [avgRating, setAvgRating] = useState<number | null>(null);
  const [ratingCount, setRatingCount] = useState(0);
  const [filter, setFilter] = useState("all");
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [likedReviewIds, setLikedReviewIds] = useState<Record<string, boolean>>({});
  const [helpfulnessVotes, setHelpfulnessVotes] = useState<Record<string, HelpfulnessVote>>({});
  const [rankOrder, setRankOrder] = useState<string[]>([]);
  const [engagementError, setEngagementError] = useState("");

  const [isFavourite, setIsFavourite] = useState(false);
  const [favouriteError, setFavouriteError] = useState("");
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [savedCollectionIds, setSavedCollectionIds] = useState<string[]>([]);
  const [likesCollectionId, setLikesCollectionId] = useState<string | null>(null);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [collectionError, setCollectionError] = useState("");
  const [onRecentlyWatched, setOnRecentlyWatched] = useState(false);
  const [regionProviders, setRegionProviders] = useState<WatchProvidersPayload | null>(watchProviders);

  const posterPath = poster?.includes("/t/p/")
    ? `/${poster.split("/").pop()}`
    : poster;

  useEffect(() => {
    setRegionProviders(watchProviders);
  }, [watchProviders]);

  useEffect(() => {
    loadUserAndReviews();
  }, [id, type]);

  useEffect(() => {
    async function loadRegionalProviders() {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) return;
      const { data: profile } = await supabase
        .from("profiles")
        .select("watch_region")
        .eq("id", authUser.id)
        .maybeSingle();
      const region = profile?.watch_region;
      if (!region) return;
      const res = await fetch(`/api/watch-providers?type=${type}&id=${id}&region=${encodeURIComponent(region)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.providers) setRegionProviders(data.providers);
    }
    void loadRegionalProviders();
  }, [id, type]);

  useEffect(() => {
    if (reviews.length === 0) return;
    const hash = window.location.hash;
    if (!hash.startsWith("#review-")) return;
    const target = document.getElementById(hash.slice(1));
    if (target) {
      requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
  }, [reviews]);

  async function loadUserAndReviews() {
    const { data: { user } } = await supabase.auth.getUser();
    setUser(user);

    let { data, error: reviewError } = await supabase
      .from("reviews")
      .select("*, profiles:user_id(id, username, display_name, avatar_url, bio, is_private)")
      .eq("tmdb_id", Number(id))
      .eq("media_type", type)
      .order("created_at", { ascending: false });

    if (reviewError) {
      const fallback = await supabase
        .from("reviews")
        .select("*, profiles:user_id(id, username, display_name, avatar_url, bio)")
        .eq("tmdb_id", Number(id))
        .eq("media_type", type)
        .order("created_at", { ascending: false });
      data = fallback.data;
    }

    let list = data || [];

    if (user) {
      const { data: following } = await supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", user.id);
      const followingIds = new Set((following || []).map((row: any) => row.following_id));
      list = list.filter((r: any) => {
        const profile = r.profiles;
        if (!profile?.is_private) return true;
        return r.user_id === user.id || followingIds.has(r.user_id);
      });
    } else {
      list = list.filter((r: any) => !r.profiles?.is_private);
    }

    if (list.length > 0) {
      const sum = list.reduce((acc: number, r: any) => acc + (Number(r.rating) || 0), 0);
      setAvgRating(Math.round((sum / list.length) * 100) / 100);
      setRatingCount(list.length);

      const reviewIds = list.map((r: any) => r.id);
      const { data: replies } = await supabase
        .from("review_replies")
        .select("*, profiles:user_id(id, username, display_name, avatar_url, bio, is_private)")
        .in("review_id", reviewIds)
        .order("created_at", { ascending: true });

      const grouped: Record<string, any[]> = {};
      (replies || []).forEach((reply: any) => {
        grouped[reply.review_id] = grouped[reply.review_id] || [];
        grouped[reply.review_id].push(reply);
      });
      setRepliesByReview(grouped);

      const engagement = await loadReviewEngagement(reviewIds, user?.id || null);
      setReviews(sortReviewsByRank(list, engagement.rankedIds, engagement.likeCounts));
    } else {
      setReviews([]);
      setAvgRating(null);
      setRatingCount(0);
      setRepliesByReview({});
      setLikeCounts({});
      setLikedReviewIds({});
      setHelpfulnessVotes({});
      setRankOrder([]);
    }

    if (user) {
      const mine = list.find((r: any) => r.user_id === user.id);
      if (mine) {
        setRating(Number(mine.rating) || 0);
        setReview(mine.body || "");
        setReviewContainsSpoilers(!!mine.contains_spoilers);
        setSubmitted(true);
      }

      const { data: watch } = await supabase
        .from("watched")
        .select("id, is_favourite")
        .eq("user_id", user.id)
        .eq("tmdb_id", Number(id))
        .eq("media_type", type)
        .maybeSingle();
      setIsFavourite(!!watch?.is_favourite);
      setOnRecentlyWatched(!!watch);

      await ensureDefaultCollections(supabase, user.id);
      const { data: cols } = await supabase
        .from("collections")
        .select("id, name, slug, can_delete")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true });
      const likesCol = (cols || []).find((c: Collection) => c.slug === LIKES_COLLECTION_SLUG);
      setLikesCollectionId(likesCol?.id ?? null);
      setCollections((cols || []).filter((c: Collection) => c.slug !== LIKES_COLLECTION_SLUG));

      if (cols && cols.length > 0) {
        const { data: items } = await supabase
          .from("collection_items")
          .select("collection_id")
          .eq("user_id", user.id)
          .eq("tmdb_id", Number(id))
          .eq("media_type", type);
        setSavedCollectionIds((items || []).map((item: any) => item.collection_id));
      }
    }
  }

  async function loadReviewEngagement(reviewIds: string[], userId: string | null) {
    const nextLikeCounts: Record<string, number> = {};
    const nextLiked: Record<string, boolean> = {};
    const nextVotes: Record<string, HelpfulnessVote> = {};
    reviewIds.forEach((reviewId) => {
      nextLikeCounts[reviewId] = 0;
    });

    const { data: likes } = await supabase
      .from("review_likes")
      .select("review_id, user_id")
      .in("review_id", reviewIds);

    (likes || []).forEach((like: { review_id: string; user_id: string }) => {
      nextLikeCounts[like.review_id] = (nextLikeCounts[like.review_id] || 0) + 1;
      if (userId && like.user_id === userId) nextLiked[like.review_id] = true;
    });

    if (userId) {
      const { data: votes } = await supabase
        .from("review_helpfulness")
        .select("review_id, vote")
        .eq("user_id", userId)
        .in("review_id", reviewIds);

      (votes || []).forEach((row: { review_id: string; vote: number }) => {
        if (row.vote === 1 || row.vote === -1) nextVotes[row.review_id] = row.vote;
      });
    }

    const { data: rankedRows } = await supabase.rpc("get_review_rank_order", {
      p_tmdb_id: Number(id),
      p_media_type: type,
    });
    const rankedIds = (rankedRows || [])
      .map((row: { review_id?: string; id?: string } | string) =>
        typeof row === "string" ? row : row.review_id || row.id || ""
      )
      .filter(Boolean);

    setLikeCounts(nextLikeCounts);
    setLikedReviewIds(nextLiked);
    setHelpfulnessVotes(nextVotes);
    setRankOrder(rankedIds);
    return { rankedIds, likeCounts: nextLikeCounts };
  }

  async function refreshReviewRanking() {
    const { data: rankedRows } = await supabase.rpc("get_review_rank_order", {
      p_tmdb_id: Number(id),
      p_media_type: type,
    });
    const rankedIds = (rankedRows || [])
      .map((row: { review_id?: string; id?: string } | string) =>
        typeof row === "string" ? row : row.review_id || row.id || ""
      )
      .filter(Boolean);
    if (rankedIds.length > 0) {
      setRankOrder(rankedIds);
      setReviews((current) => sortReviewsByRank(current, rankedIds));
    }
  }

  async function toggleReviewLike(reviewId: string) {
    if (!user) {
      setEngagementError("Sign in to like reviews");
      return;
    }
    setEngagementError("");
    const alreadyLiked = !!likedReviewIds[reviewId];

    setLikedReviewIds((current) => ({ ...current, [reviewId]: !alreadyLiked }));
    setLikeCounts((current) => ({
      ...current,
      [reviewId]: Math.max(0, (current[reviewId] || 0) + (alreadyLiked ? -1 : 1)),
    }));

    const { error } = alreadyLiked
      ? await supabase.from("review_likes").delete().eq("review_id", reviewId).eq("user_id", user.id)
      : await supabase.from("review_likes").insert({ review_id: reviewId, user_id: user.id });

    if (error) {
      setLikedReviewIds((current) => ({ ...current, [reviewId]: alreadyLiked }));
      setLikeCounts((current) => ({
        ...current,
        [reviewId]: Math.max(0, (current[reviewId] || 0) + (alreadyLiked ? 1 : -1)),
      }));
      setEngagementError("Could not update this like. Please try again.");
      return;
    }

    if (!alreadyLiked) {
      const review = reviews.find((r) => r.id === reviewId);
      if (review?.user_id && review.user_id !== user.id) {
        await notifyUsers(supabase, [
          {
            user_id: review.user_id,
            actor_id: user.id,
            type: "review_like",
            body: `Someone liked your review of ${title}`,
            link: `/title/${type}/${id}#review-${reviewId}`,
          },
        ]);
      }
    }

    await refreshReviewRanking();
  }

  async function voteReviewHelpfulness(reviewId: string, vote: HelpfulnessVote) {
    if (!user) {
      setEngagementError("Sign in to rate review helpfulness");
      return;
    }
    const ownReview = reviews.some((r) => r.id === reviewId && r.user_id === user.id);
    if (ownReview) return;
    setEngagementError("");
    const previous = helpfulnessVotes[reviewId] || null;
    const nextVote = previous === vote ? null : vote;

    setHelpfulnessVotes((current) => {
      const updated = { ...current };
      if (nextVote) updated[reviewId] = nextVote;
      else delete updated[reviewId];
      return updated;
    });

    let error = null;
    if (!nextVote) {
      const result = await supabase
        .from("review_helpfulness")
        .delete()
        .eq("review_id", reviewId)
        .eq("user_id", user.id);
      error = result.error;
    } else if (previous) {
      const result = await supabase
        .from("review_helpfulness")
        .update({ vote: nextVote, updated_at: new Date().toISOString() })
        .eq("review_id", reviewId)
        .eq("user_id", user.id);
      error = result.error;
    } else {
      const result = await supabase.from("review_helpfulness").insert({
        review_id: reviewId,
        user_id: user.id,
        vote: nextVote,
      });
      error = result.error;
    }

    if (error) {
      setHelpfulnessVotes((current) => {
        const updated = { ...current };
        if (previous) updated[reviewId] = previous;
        else delete updated[reviewId];
        return updated;
      });
      setEngagementError("Could not save your helpfulness vote. Please try again.");
      return;
    }

    await refreshReviewRanking();
  }

  async function submitReview() {
    if (!user) {
      setSaveError("You must be signed in to post a review");
      return;
    }
    if (!rating) {
      setSaveError("Please select a rating");
      return;
    }

    setSaving(true);
    setSaveError("");

    await supabase.from("profiles").upsert({
      id: user.id,
      display_name: user.user_metadata?.full_name || user.email?.split("@")[0] || "User",
    }, { onConflict: "id" });

    const { error } = await supabase.from("reviews").upsert(
      {
        user_id: user.id,
        tmdb_id: Number(id),
        media_type: type,
        rating,
        body: review.trim() || null,
        contains_spoilers: reviewContainsSpoilers,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,tmdb_id,media_type" }
    );

    if (!error) {
      const { data: existingWatch } = await supabase
        .from("watched")
        .select("id")
        .eq("user_id", user.id)
        .eq("tmdb_id", Number(id))
        .eq("media_type", type)
        .maybeSingle();

      if (existingWatch) {
        await supabase.from("watched").update({
          rating,
          title,
          poster_path: posterPath,
        }).eq("id", existingWatch.id);
      } else {
        await supabase.from("watched").insert({
          user_id: user.id,
          tmdb_id: Number(id),
          media_type: type,
          rating,
          title,
          poster_path: posterPath,
          is_favourite: false,
        });
      }
    }

    setSaving(false);

    if (error) {
      setSaveError(error.message);
      console.error("Review error:", error);
    } else {
      setSubmitted(true);
      loadUserAndReviews();
    }
  }

  async function toggleFavourite() {
    if (!user) {
      setFavouriteError("Sign in to favourite titles");
      return;
    }
    setFavouriteError("");

    if (isFavourite) {
      const { error } = await supabase
        .from("watched")
        .update({ is_favourite: false })
        .eq("user_id", user.id)
        .eq("tmdb_id", Number(id))
        .eq("media_type", type);
      if (error) setFavouriteError(error.message);
      else setIsFavourite(false);
      return;
    }

    const { count } = await supabase
      .from("watched")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("is_favourite", true);

    if ((count || 0) >= 3) {
      setFavouriteError("You can only have up to 3 favourite watches.");
      return;
    }

    const { data: existingWatch } = await supabase
      .from("watched")
      .select("id")
      .eq("user_id", user.id)
      .eq("tmdb_id", Number(id))
      .eq("media_type", type)
      .maybeSingle();

    const payload = {
      user_id: user.id,
      tmdb_id: Number(id),
      media_type: type,
      title,
      poster_path: posterPath,
      is_favourite: true,
      rating: rating || null,
    };

    const { error } = existingWatch
      ? await supabase.from("watched").update({ is_favourite: true, title, poster_path: posterPath }).eq("id", existingWatch.id)
      : await supabase.from("watched").insert(payload);

    if (error) setFavouriteError(error.message);
    else setIsFavourite(true);
  }

  async function toggleLikesCollection() {
    if (!user) {
      setCollectionError("Sign in to like titles");
      return;
    }
    if (!likesCollectionId) {
      setCollectionError("Likes collection is not ready yet. Refresh the page.");
      return;
    }
    await toggleSaveToCollection(likesCollectionId);
  }

  async function toggleSaveToCollection(collectionId: string) {
    if (!user) return;
    setCollectionError("");
    const alreadySaved = savedCollectionIds.includes(collectionId);

    if (alreadySaved) {
      const { error } = await supabase
        .from("collection_items")
        .delete()
        .eq("collection_id", collectionId)
        .eq("user_id", user.id)
        .eq("tmdb_id", Number(id))
        .eq("media_type", type);
      if (error) setCollectionError(error.message);
      else setSavedCollectionIds((ids) => ids.filter((cid) => cid !== collectionId));
      return;
    }

    const { error } = await supabase.from("collection_items").insert({
      collection_id: collectionId,
      user_id: user.id,
      tmdb_id: Number(id),
      media_type: type,
      title,
      poster_path: posterPath,
    });
    if (error) {
      setCollectionError(
        error.message.toLowerCase().includes("duplicate") || error.code === "23505"
          ? "Already added"
          : error.message
      );
    } else setSavedCollectionIds((ids) => [...ids, collectionId]);
  }

  async function toggleRecentlyWatchedList() {
    if (!user) return;
    setCollectionError("");
    if (onRecentlyWatched) {
      const { error } = await supabase
        .from("watched")
        .delete()
        .eq("user_id", user.id)
        .eq("tmdb_id", Number(id))
        .eq("media_type", type);
      if (error) setCollectionError(error.message);
      else {
        setOnRecentlyWatched(false);
        if (isFavourite) setIsFavourite(false);
      }
      return;
    }

    const { data: existingWatch } = await supabase
      .from("watched")
      .select("id")
      .eq("user_id", user.id)
      .eq("tmdb_id", Number(id))
      .eq("media_type", type)
      .maybeSingle();

    const payload = {
      user_id: user.id,
      tmdb_id: Number(id),
      media_type: type,
      title,
      poster_path: posterPath,
      is_favourite: isFavourite,
      rating: rating || null,
    };

    const { error } = existingWatch
      ? await supabase.from("watched").update({ title, poster_path: posterPath }).eq("id", existingWatch.id)
      : await supabase.from("watched").insert({ ...payload, is_favourite: false });

    if (error) setCollectionError(error.message);
    else setOnRecentlyWatched(true);
  }

  async function createCollectionAndSave() {
    if (!user || !newCollectionName.trim()) return;
    setCollectionError("");
    const slug = slugifyCollectionName(newCollectionName);
    const { data, error } = await supabase
      .from("collections")
      .insert({
        user_id: user.id,
        name: newCollectionName.trim(),
        slug,
        is_default: false,
        can_delete: true,
      })
      .select("id, name, slug, can_delete")
      .single();

    if (error) {
      setCollectionError(error.message);
      return;
    }

    setCollections((cols) => [...cols, data]);
    setNewCollectionName("");
    await toggleSaveToCollection(data.id);
  }

  async function submitReply(reviewId: string, parentId?: string) {
    if (!user) return;
    const draftKey = parentId || reviewId;
    const body = (replyDrafts[draftKey] || "").trim();
    if (!body) return;

    const payload: Record<string, string> = {
      review_id: reviewId,
      user_id: user.id,
      body,
    };
    if (parentId) payload.parent_id = parentId;

    let { error } = await supabase.from("review_replies").insert(payload);
    if (error && parentId) {
      const fallback = await supabase.from("review_replies").insert({
        review_id: reviewId,
        user_id: user.id,
        body,
      });
      error = fallback.error;
    }

    if (!error) {
      const review = reviews.find((r) => r.id === reviewId);
      const parentReply = parentId
        ? (repliesByReview[reviewId] || []).find((r) => r.id === parentId)
        : null;
      const targets = new Set<string>();
      if (review?.user_id && review.user_id !== user.id) targets.add(review.user_id);
      if (parentReply?.user_id && parentReply.user_id !== user.id) targets.add(parentReply.user_id);
      if (targets.size > 0) {
        await notifyUsers(
          supabase,
          [...targets].map((user_id) => ({
            user_id,
            actor_id: user.id,
            type: "review_reply",
            body: `New reply on your review of ${title}`,
            link: `/title/${type}/${id}#review-${reviewId}`,
          }))
        );
      }
      setReplyDrafts((drafts) => ({ ...drafts, [draftKey]: "" }));
      setReplyOpen((open) => ({ ...open, [draftKey]: false, [reviewId]: true }));
      loadUserAndReviews();
    }
  }

  async function deleteReview(reviewId: string) {
    if (!user) return;
    const { error } = await supabase
      .from("reviews")
      .delete()
      .eq("id", reviewId)
      .eq("user_id", user.id);
    setConfirmDeleteReview(null);
    if (error) {
      setSaveError(error.message);
      return;
    }
    setSubmitted(false);
    setRating(0);
    setReview("");
    loadUserAndReviews();
  }

  async function submitReviewReport(reason: string, description: string) {
    if (!reportReview) return "Nothing to report.";
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reason,
        description,
        reportedUsername: reportUsername(reportReview.profiles),
        reportedUserId: reportReview.user_id,
        reviewId: reportReview.id,
        kind: "review",
      }),
    });
    const data = await res.json();
    if (!res.ok) return data.error || "Could not send that report.";
    return null;
  }

  async function deleteReply(replyId: string) {
    if (!user) return;
    await supabase
      .from("review_replies")
      .delete()
      .eq("id", replyId)
      .eq("user_id", user.id);
    setConfirmDeleteReply(null);
    loadUserAndReviews();
  }

  function childReplies(reviewId: string, parentId: string | null) {
    return (repliesByReview[reviewId] || []).filter((reply) =>
      parentId ? reply.parent_id === parentId : !reply.parent_id
    );
  }

  function renderReplies(reviewId: string, parentId: string | null, depth: number) {
    return childReplies(reviewId, parentId).map((reply) => {
      const nested = childReplies(reviewId, reply.id);
      const draftKey = reply.id;
      return (
        <div key={reply.id} className={`${depth > 0 ? "ml-3" : ""} pl-3 border-l border-[var(--border-gold)]`}>
          <UserPreview
            profile={{
              id: reply.user_id,
              username: reply.profiles?.username,
              display_name: reply.profiles?.display_name,
              avatar_url: reply.profiles?.avatar_url,
              bio: reply.profiles?.bio,
              is_private: reply.profiles?.is_private,
            }}
            currentUserId={user?.id}
            size={28}
          />
          <p className="text-sm text-[var(--text-secondary)] mt-1 whitespace-pre-wrap">{reply.body}</p>
          <div className="flex items-center gap-3 mt-1">
            <button
              onClick={() => setReplyOpen((open) => ({ ...open, [draftKey]: !open[draftKey] }))}
              className="hover-action-text text-xs text-gold"
            >
              {nested.length > 0 ? `${nested.length} repl${nested.length === 1 ? "y" : "ies"}` : "Reply"}
            </button>
            {user?.id === reply.user_id && (
              <button
                type="button"
                onClick={() => setConfirmDeleteReply(reply.id)}
                className="hover-action-text text-xs text-red-400"
              >
                Delete
              </button>
            )}
          </div>
          {(replyOpen[draftKey] || nested.length > 0) && (
            <div className="mt-2 space-y-3">
              {renderReplies(reviewId, reply.id, depth + 1)}
              {replyOpen[draftKey] && (
                user ? (
                  <div className="flex gap-2">
                    <input
                      className="cinema-input text-sm"
                      placeholder="Write a reply..."
                      value={replyDrafts[draftKey] || ""}
                      onChange={(e) => setReplyDrafts((drafts) => ({ ...drafts, [draftKey]: e.target.value }))}
                      onKeyDown={(e) => e.key === "Enter" && submitReply(reviewId, reply.id)}
                    />
                    <button onClick={() => submitReply(reviewId, reply.id)} className="btn-gold text-sm">Reply</button>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    <Link href="/auth" className="text-gold hover:underline">Sign in</Link> to reply.
                  </p>
                )
              )}
            </div>
          )}
        </div>
      );
    });
  }

  const filteredReviews = sortReviewsByRank(
    reviews.filter((r) => {
      const rt = Number(r.rating) || 0;
      if (filter === "all") return true;
      if (filter === "good") return rt >= 3.5;
      if (filter === "bad") return rt < 2.5;
      if (filter === "5") return rt >= 4.75;
      if (filter === "4") return rt >= 3.75 && rt < 4.75;
      if (filter === "3") return rt >= 2.75 && rt < 3.75;
      if (filter === "2") return rt >= 1.75 && rt < 2.75;
      if (filter === "1") return rt < 1.75;
      return true;
    }),
    rankOrder,
    likeCounts
  );

  const isLiked = !!(likesCollectionId && savedCollectionIds.includes(likesCollectionId));
  const isSaved =
    onRecentlyWatched ||
    savedCollectionIds.some((cid) => cid !== likesCollectionId);

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="flex flex-col md:flex-row gap-8 mb-8 items-start">
        <div className="w-full max-w-sm md:w-80 flex-shrink-0">
          <div className="aspect-[2/3] bg-[var(--bg-elevated)] rounded-lg overflow-hidden">
            {poster ? (
              <img src={poster} alt={title} className="w-full h-full object-cover object-center" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[var(--text-muted)]">No poster</div>
            )}
          </div>
          <div className="flex items-center gap-2 mt-3">
            <button
              type="button"
              onClick={() => void toggleLikesCollection()}
              title={isLiked ? "Remove from Likes" : "Add to Likes"}
              className={`title-action-favourite w-11 h-11 rounded-full border flex items-center justify-center ${
                isLiked
                  ? "bg-red-600 border-red-500 text-white"
                  : "border-[var(--border)] text-[var(--text-muted)] hover:border-red-400 hover:text-red-400"
              }`}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill={isLiked ? "currentColor" : "none"} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => void toggleFavourite()}
              title={isFavourite ? "Remove from favourite watches" : "Favourite watch (star)"}
              className={`title-action-star w-11 h-11 rounded-full border flex items-center justify-center ${
                isFavourite
                  ? "bg-yellow-400 border-yellow-300 text-[#0a0c12]"
                  : "border-yellow-400/80 text-yellow-300 hover:bg-yellow-400/10"
              }`}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill={isFavourite ? "currentColor" : "none"} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  setCollectionError("Sign in to save titles");
                  return;
                }
                setShowSaveModal(true);
              }}
              title="Save to collections"
              className={`title-action-save h-11 flex-1 min-w-0 px-3 rounded-full border flex items-center justify-center gap-2 font-medium text-sm ${
                isSaved
                  ? "bg-[var(--bg-elevated)] border-[var(--gold)] text-gold"
                  : "border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--gold)] hover:text-gold"
              }`}
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill={isSaved ? "currentColor" : "none"} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
              </svg>
              Save
            </button>
          </div>
          {favouriteError && <p className="text-red-400 text-sm mt-2">{favouriteError}</p>}
          {collectionError && !showSaveModal && <p className="text-red-400 text-sm mt-2">{collectionError}</p>}
        </div>

        <div className="flex-1 min-w-0">
          <span className="inline-block text-xs font-semibold uppercase tracking-wider text-gold border border-[var(--border-gold)] bg-[var(--gold-glow)] px-2.5 py-0.5 rounded-full mb-2">
            {mediaTypeLabel(type)}
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold mb-2">{title}</h1>
          <p className="text-[var(--text-secondary)] mb-1">{year}</p>
          <div className="flex flex-wrap items-center gap-3 mb-4">
            {genres && (
              <p className="text-sm text-[var(--text-secondary)]">
                <span className="text-[var(--text-muted)]">Genre · </span>
                {genres}
              </p>
            )}
            <ContentRatingBadge
              mediaType={type === "tv" ? "tv" : "movie"}
              releaseDates={releaseDates}
              contentRatings={contentRatings}
            />
            {tmdbRating && <p className="text-sm text-[var(--text-muted)]">TMDB ★ {tmdbRating}</p>}
          </div>
          <p className="text-[var(--text-secondary)] mb-6 max-w-xl leading-relaxed">{overview}</p>

          <StreamingPlatforms providers={regionProviders} />
        </div>
      </div>

      <div className="mb-10">
        <div className="mb-6">
          <p className="text-sm text-[var(--text-secondary)] mb-2">Your rating on Flixxed</p>
          <StarRating value={rating} onChange={setRating} size="lg" />
          <p className="text-xs text-[var(--text-muted)] mt-1">Click on a star — left side = 0.25, right side = full</p>
        </div>

        {!submitted ? (
          <div>
            <label className="block text-sm text-[var(--text-secondary)] mb-2">
              Write a review (stays only on Flixxed)
            </label>
            <textarea
              className="cinema-input min-h-[120px] mb-3"
              value={review}
              onChange={(e) => setReview(e.target.value)}
              placeholder="What did you think?"
            />
            <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)] mb-3">
              <input
                type="checkbox"
                checked={reviewContainsSpoilers}
                onChange={(e) => setReviewContainsSpoilers(e.target.checked)}
              />
              This review contains spoilers
            </label>
            {saveError && <p className="text-red-400 text-sm mb-2">{saveError}</p>}
            <button onClick={submitReview} className="btn-gold" disabled={!rating || saving}>
              {saving ? "Saving..." : user ? "Log & Review" : "Sign in to review"}
            </button>
          </div>
        ) : (
          <div className="cinema-card p-4 border-[var(--border-gold)]">
            <p className="text-gold text-sm mb-1">✓ Logged · ★ {rating.toFixed(2)}</p>
            {review ? (
              <ReviewSpoilerBody
                body={review}
                containsSpoilers={reviewContainsSpoilers}
                alwaysVisible
              />
            ) : (
              <p className="text-sm mt-1 text-[var(--text-muted)]">No written review.</p>
            )}
            {(() => {
              const mine = reviews.find((r) => r.user_id === user?.id);
              return mine?.created_at ? (
                <p className="text-xs text-[var(--text-muted)] mt-2">
                  Posted <time dateTime={mine.created_at}>{formatPostedAt(mine.created_at)}</time>
                </p>
              ) : null;
            })()}
            <div className="flex items-center gap-3 mt-2">
              <button onClick={() => setSubmitted(false)} className="text-xs text-[var(--text-muted)] hover:text-gold">
                Edit
              </button>
              <button
                onClick={() => {
                  const mine = reviews.find((r) => r.user_id === user?.id);
                  if (mine) setConfirmDeleteReview(mine.id);
                }}
                className="text-xs text-red-400 hover:underline"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-[var(--border)] pt-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl font-semibold mb-1">Reviews on Flixxed</h2>
            {ratingCount > 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                <span className="text-gold font-medium">★ {avgRating?.toFixed(2)}</span>
                {" "}average from {ratingCount} rating{ratingCount !== 1 ? "s" : ""}
              </p>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">No ratings yet — be the first!</p>
            )}
          </div>
          <div className="relative">
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="cinema-input appearance-none pr-8 text-sm py-2 cursor-pointer"
            >
              <option value="all">All reviews</option>
              <option value="good">Good (3.5+)</option>
              <option value="bad">Bad (under 2.5)</option>
              <option value="5">5 stars</option>
              <option value="4">4 stars</option>
              <option value="3">3 stars</option>
              <option value="2">2 stars</option>
              <option value="1">1 star & under</option>
            </select>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none text-xs">▼</span>
          </div>
        </div>

        {engagementError && (
          <p className="text-xs text-red-400 mb-3">{engagementError}</p>
        )}

        <div className="space-y-4">
          {filteredReviews.length === 0 ? (
            <p className="text-[var(--text-muted)] text-sm py-6 text-center">No reviews match this filter.</p>
          ) : (
            filteredReviews.map((r) => (
              <div key={r.id} id={`review-${r.id}`} className="cinema-card p-4 scroll-mt-24">
                <div className="flex flex-col gap-1 mb-1.5 -mt-0.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <UserPreview
                        size={32}
                        profile={{
                          id: r.user_id,
                          username: r.profiles?.username,
                          display_name: r.profiles?.display_name,
                          avatar_url: r.profiles?.avatar_url,
                          bio: r.profiles?.bio,
                          is_private: r.profiles?.is_private,
                        }}
                        currentUserId={user?.id}
                        ratingSlot={
                          <span className="text-xs text-gold shrink-0">
                            ★ {Number(r.rating).toFixed(2)}
                          </span>
                        }
                        footer={
                          r.created_at ? (
                            <time
                              className="text-xs leading-snug text-[var(--text-muted)]"
                              dateTime={r.created_at}
                            >
                              {formatPostedAt(r.created_at)}
                            </time>
                          ) : null
                        }
                      />
                    </div>
                    {user?.id !== r.user_id && (
                      <div className="hidden sm:block shrink-0">
                        <ReviewHelpfulness
                          vote={helpfulnessVotes[r.id] || null}
                          onVote={(vote) => void voteReviewHelpfulness(r.id, vote)}
                          onReport={() => setReportReview(r)}
                        />
                      </div>
                    )}
                  </div>
                  {user?.id !== r.user_id && (
                    <div className="sm:hidden flex justify-end">
                      <ReviewHelpfulness
                        vote={helpfulnessVotes[r.id] || null}
                        onVote={(vote) => void voteReviewHelpfulness(r.id, vote)}
                        onReport={() => setReportReview(r)}
                      />
                    </div>
                  )}
                </div>
                {r.body && (
                  <ReviewSpoilerBody
                    body={r.body}
                    containsSpoilers={r.contains_spoilers}
                    alwaysVisible={user?.id === r.user_id}
                  />
                )}
                {user?.id === r.user_id && (
                  <button
                    onClick={() => setConfirmDeleteReview(r.id)}
                    className="hover-action-text text-xs text-red-400 mt-2"
                  >
                    Delete review
                  </button>
                )}

                <div className="mt-3 pt-3 border-t border-[var(--border)]">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void toggleReviewLike(r.id)}
                      aria-label={likedReviewIds[r.id] ? "Unlike review" : "Like review"}
                      aria-pressed={!!likedReviewIds[r.id]}
                      className={`inline-flex items-center gap-1.5 text-xs transition-colors ${
                        likedReviewIds[r.id]
                          ? "text-red-400"
                          : "text-[var(--text-muted)] hover:text-red-400"
                      }`}
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill={likedReviewIds[r.id] ? "currentColor" : "none"} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                      </svg>
                      <span>{likeCounts[r.id] || 0}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setReplyOpen((open) => ({ ...open, [r.id]: !open[r.id] }))}
                      aria-label="Comment on review"
                      aria-expanded={!!replyOpen[r.id]}
                      className={`hover-action-icon group/comment inline-flex items-center gap-1.5 text-xs transition-colors hover:underline ${
                        replyOpen[r.id] ? "text-gold" : "text-[var(--text-muted)] hover:text-gold"
                      }`}
                    >
                      <svg className="w-4 h-4 transition-colors group-hover/comment:text-gold" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h8M8 14h5m-9 6l1.4-3.2A8 8 0 1112 20H5z" />
                      </svg>
                      {(repliesByReview[r.id] || []).length > 0 && (
                        <span>{(repliesByReview[r.id] || []).length}</span>
                      )}
                    </button>
                  </div>

                  {replyOpen[r.id] && (
                    <div className="mt-3 space-y-3">
                      {renderReplies(r.id, null, 0)}

                      {user ? (
                        <div className="flex gap-2">
                          <input
                            className="cinema-input text-sm"
                            placeholder="Write a reply..."
                            value={replyDrafts[r.id] || ""}
                            onChange={(e) => setReplyDrafts((drafts) => ({ ...drafts, [r.id]: e.target.value }))}
                            onKeyDown={(e) => e.key === "Enter" && submitReply(r.id)}
                          />
                          <button onClick={() => submitReply(r.id)} className="btn-gold text-sm">Reply</button>
                        </div>
                      ) : (
                        <p className="text-xs text-[var(--text-muted)]">
                          <Link href="/auth" className="text-gold hover:underline">Sign in</Link> to reply.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {confirmDeleteReview && (
        <ConfirmDialog
          title="Are you sure you want to delete this review?"
          confirmLabel="Delete"
          onCancel={() => setConfirmDeleteReview(null)}
          onConfirm={() => void deleteReview(confirmDeleteReview)}
        />
      )}

      {reportReview && (
        <ReportModal
          username={reportUsername(reportReview.profiles)}
          onClose={() => setReportReview(null)}
          onSubmit={submitReviewReport}
        />
      )}

      {confirmDeleteReply && (
        <ConfirmDialog
          title="Are you sure you want to delete this reply?"
          confirmLabel="Delete"
          onCancel={() => setConfirmDeleteReply(null)}
          onConfirm={() => void deleteReply(confirmDeleteReply)}
        />
      )}

      {showSaveModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="cinema-card p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Save to a collection</h3>
              <button onClick={() => setShowSaveModal(false)} className="text-2xl text-[var(--text-muted)] hover:text-white">×</button>
            </div>
            <div className="space-y-2 mb-4">
              <button
                type="button"
                onClick={() => void toggleLikesCollection()}
                className={`w-full text-left px-4 py-3 rounded-lg border transition-colors ${
                  isLiked
                    ? "border-red-400 bg-red-500/15 text-red-200"
                    : "border-[var(--border)] hover:border-red-400"
                }`}
              >
                {isLiked ? "On · " : ""}Likes
              </button>
              <button
                type="button"
                onClick={() => void toggleRecentlyWatchedList()}
                className={`w-full text-left px-4 py-3 rounded-lg border transition-colors ${
                  onRecentlyWatched
                    ? "border-[var(--gold)] bg-[var(--gold-glow)] text-gold"
                    : "border-[var(--border)] hover:border-[var(--gold)]"
                }`}
              >
                {onRecentlyWatched ? "On · " : ""}Recently watched
              </button>
              <button
                type="button"
                onClick={() => void toggleFavourite()}
                className={`w-full text-left px-4 py-3 rounded-lg border transition-colors ${
                  isFavourite
                    ? "border-yellow-400 bg-yellow-400/15 text-yellow-200"
                    : "border-[var(--border)] hover:border-yellow-400"
                }`}
              >
                {isFavourite ? "On · " : ""}Favourite watches{" "}
                <span className="text-[var(--text-muted)]">(star · max 3)</span>
              </button>
              {collections.map((collection) => {
                const saved = savedCollectionIds.includes(collection.id);
                return (
                  <button
                    key={collection.id}
                    onClick={() => toggleSaveToCollection(collection.id)}
                    className={`w-full text-left px-4 py-3 rounded-lg border transition-colors ${
                      saved
                        ? "border-yellow-400 bg-yellow-400/15 text-yellow-200"
                        : "border-[var(--border)] hover:border-yellow-400"
                    }`}
                  >
                    {saved ? "Saved · " : ""}{collection.name}
                  </button>
                );
              })}
            </div>
            <p className="text-sm text-[var(--text-secondary)] mb-2">Or make your own collection</p>
            <div className="flex gap-2">
              <input
                className="cinema-input"
                placeholder="Collection name"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
              />
              <button onClick={createCollectionAndSave} className="btn-gold text-sm whitespace-nowrap">Create</button>
            </div>
            {(collectionError || favouriteError) && (
              <p className="text-red-400 text-sm mt-3">{collectionError || favouriteError}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
