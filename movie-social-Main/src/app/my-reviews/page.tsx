"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { DISCOVER_GENRES } from "@/lib/discoverGenres";
import { displayName, profileHref } from "@/lib/profile";
import { posterUrl } from "@/lib/tmdb";
import SearchField from "@/components/SearchField";
import { ReviewSpoilerPreview } from "@/components/ReviewSpoilerBody";
import { formatPostedAt } from "@/lib/formatPostedAt";

interface ReviewRow {
  id: string;
  tmdb_id: number;
  media_type: string;
  rating: number | null;
  body: string | null;
  contains_spoilers?: boolean | null;
  created_at: string;
  titleName?: string;
  poster_path?: string | null;
  genreIds?: number[];
}

interface DiscoverReview {
  id: string;
  tmdb_id: number;
  media_type: string;
  rating: number | null;
  body: string | null;
  contains_spoilers?: boolean | null;
  created_at: string;
  title: string;
  poster_path: string | null;
  author: {
    id: string;
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
  } | null;
}

type ReviewsTab = "mine" | "discover";

export default function MyReviewsPage() {
  const supabase = createClient();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [tab, setTab] = useState<ReviewsTab>("mine");
  const [search, setSearch] = useState("");
  const [genre, setGenre] = useState("all");
  const [discoverResults, setDiscoverResults] = useState<DiscoverReview[]>([]);
  const [discoverLoading, setDiscoverLoading] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push("/auth");
        return;
      }

      const { data } = await supabase
        .from("reviews")
        .select("id, tmdb_id, media_type, rating, body, contains_spoilers, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      const rows = data || [];
      const enriched = await Promise.all(
        rows.map(async (row) => {
          try {
            const res = await fetch(`/api/search/title?type=${row.media_type}&id=${row.tmdb_id}`);
            const meta = await res.json();
            return {
              ...row,
              titleName: meta.title || meta.name || `Title ${row.tmdb_id}`,
              poster_path: meta.poster_path,
              genreIds: (meta.genres || []).map((g: { id: number }) => g.id),
            };
          } catch {
            return { ...row, titleName: `Title ${row.tmdb_id}`, genreIds: [] };
          }
        })
      );
      setReviews(enriched);
      setLoading(false);
    }
    void load();
  }, [router, supabase]);

  useEffect(() => {
    if (tab !== "discover") {
      setDiscoverResults([]);
      setDiscoverLoading(false);
      return;
    }

    const trimmed = search.trim();
    if (trimmed.length < 2) {
      setDiscoverResults([]);
      setDiscoverLoading(false);
      return;
    }

    setDiscoverLoading(true);
    const timer = window.setTimeout(() => {
      void fetch(`/api/reviews/search?q=${encodeURIComponent(trimmed)}`)
        .then((res) => res.json())
        .then((data) => setDiscoverResults(data.reviews || []))
        .catch(() => setDiscoverResults([]))
        .finally(() => setDiscoverLoading(false));
    }, 300);

    return () => window.clearTimeout(timer);
  }, [tab, search]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const genreDef = DISCOVER_GENRES.find((g) => g.slug === genre);
    return reviews.filter((row) => {
      if (needle) {
        const inTitle = (row.titleName || "").toLowerCase().includes(needle);
        const inBody = (row.body || "").toLowerCase().includes(needle);
        if (!inTitle && !inBody) return false;
      }
      if (genre === "all" || !genreDef) return true;
      const ids = row.genreIds || [];
      if (genreDef.movieGenreId && ids.includes(genreDef.movieGenreId)) return true;
      if (genreDef.tvGenreId && ids.includes(genreDef.tvGenreId)) return true;
      return false;
    });
  }, [genre, reviews, search]);

  const searchPlaceholder =
    tab === "mine"
      ? "Search by movie, show, or words in your review…"
      : "Search reviews by movie, username, or review text…";

  if (loading) {
    return <div className="max-w-4xl mx-auto px-4 py-20 text-center text-[var(--text-muted)]">Loading your reviews…</div>;
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-bold mb-2">Reviews</h1>
      <p className="text-[var(--text-secondary)] mb-6">Your posts on Flixxed, plus discover what others are saying.</p>

      <div className="flex gap-2 mb-6">
        <button
          type="button"
          onClick={() => setTab("mine")}
          className={`flex-1 sm:flex-none text-sm py-2 px-4 rounded ${tab === "mine" ? "btn-gold" : "btn-outline-gold"}`}
        >
          Your reviews
        </button>
        <button
          type="button"
          onClick={() => setTab("discover")}
          className={`flex-1 sm:flex-none text-sm py-2 px-4 rounded ${tab === "discover" ? "btn-gold" : "btn-outline-gold"}`}
        >
          Discover
        </button>
      </div>

      <div className="flex flex-row items-center gap-3 mb-6">
        <SearchField
          className="flex-1"
          placeholder={searchPlaceholder}
          value={search}
          onChange={setSearch}
        />
        {tab === "mine" && (
          <div className="relative shrink-0 w-[6.75rem]">
            <select
              className="cinema-input w-full appearance-none pr-7 text-sm py-2 cursor-pointer"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              aria-label="Filter by genre"
            >
              <option value="all">All genres</option>
              {DISCOVER_GENRES.map((g) => (
                <option key={g.slug} value={g.slug}>
                  {g.label}
                </option>
              ))}
            </select>
            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none text-[10px]">
              ▼
            </span>
          </div>
        )}
      </div>

      {tab === "mine" ? (
        filtered.length === 0 ? (
          <p className="text-[var(--text-muted)]">No reviews match this filter.</p>
        ) : (
          <div className="space-y-3">
            {filtered.map((row) => (
              <Link
                key={row.id}
                href={`/title/${row.media_type}/${row.tmdb_id}#review-${row.id}`}
                className="review-card-link cinema-card p-4 flex gap-4 items-start border border-[var(--border)] hover:border-[var(--gold)] transition-colors"
              >
                <div className="w-12 h-16 rounded bg-[var(--bg-elevated)] overflow-hidden flex-shrink-0">
                  {row.poster_path ? (
                    <img src={posterUrl(row.poster_path, "w185") || ""} alt="" className="w-full h-full object-cover" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="review-card-title font-semibold truncate">{row.titleName}</p>
                  <p className="text-xs text-gold mb-1">★ {Number(row.rating).toFixed(1)}</p>
                  <ReviewSpoilerPreview body={row.body} containsSpoilers={row.contains_spoilers} />
                  <p className="text-xs text-[var(--text-muted)] mt-2">
                    <time dateTime={row.created_at}>{formatPostedAt(row.created_at)}</time>
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )
      ) : discoverLoading ? (
        <p className="text-[var(--text-muted)]">Searching reviews…</p>
      ) : search.trim().length < 2 ? (
        <p className="text-[var(--text-muted)]">Type at least 2 characters to search public reviews across Flixxed.</p>
      ) : discoverResults.length === 0 ? (
        <p className="text-[var(--text-muted)]">No matching reviews found. Private accounts only appear if you follow them.</p>
      ) : (
        <div className="space-y-3">
          {discoverResults.map((row) => (
            <Link
              key={row.id}
              href={`/title/${row.media_type}/${row.tmdb_id}#review-${row.id}`}
              className="review-card-link cinema-card p-4 flex gap-4 items-start border border-[var(--border)] hover:border-[var(--gold)] transition-colors"
            >
              <div className="w-12 h-16 rounded bg-[var(--bg-elevated)] overflow-hidden flex-shrink-0">
                {row.poster_path ? (
                  <img src={posterUrl(row.poster_path, "w185") || ""} alt="" className="w-full h-full object-cover" />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="review-card-title font-semibold truncate">{row.title}</p>
                {row.author && (
                  <p className="text-xs text-[var(--text-muted)] mb-1 truncate">
                    by{" "}
                    <span
                      className="text-gold hover:underline"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        router.push(profileHref(row.author!));
                      }}
                    >
                      {displayName(row.author)}
                    </span>
                  </p>
                )}
                <p className="text-xs text-gold mb-1">★ {Number(row.rating).toFixed(1)}</p>
                <ReviewSpoilerPreview body={row.body} containsSpoilers={row.contains_spoilers} />
                <p className="text-xs text-[var(--text-muted)] mt-2">
                  <time dateTime={row.created_at}>{formatPostedAt(row.created_at)}</time>
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}