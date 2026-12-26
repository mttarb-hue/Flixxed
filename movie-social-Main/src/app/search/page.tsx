"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { posterUrl } from "@/lib/tmdb";
import { createClient } from "@/lib/supabase/client";
import Avatar from "@/components/Avatar";
import { displayName } from "@/lib/profile";
import DiscoverCatalog, { type DiscoverFeedMode } from "@/components/DiscoverCatalog";
import PersonalizedSpotlight from "@/components/PersonalizedSpotlight";
import TopTenRightNow from "@/components/TopTenRightNow";
import { ReviewSpoilerPreview } from "@/components/ReviewSpoilerBody";
import { formatPostedAt } from "@/lib/formatPostedAt";
import { DISCOVER_GENRES, type DiscoverGenreSlug } from "@/lib/discoverGenres";

type Filter = "all" | "movies" | "people" | "communities" | "reviews";

function SearchContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const initialFeed = parseDiscoverFeed(searchParams.get("feed"));

  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<Filter>("all");
  const [movieResults, setMovieResults] = useState<any[]>([]);
  const [peopleResults, setPeopleResults] = useState<any[]>([]);
  const [communityResults, setCommunityResults] = useState<any[]>([]);
  const [reviewResults, setReviewResults] = useState<any[]>([]);
  const [topWeekReviews, setTopWeekReviews] = useState<any[]>([]);
  const [topWeekLoading, setTopWeekLoading] = useState(false);
  const [loading, setLoading] = useState(false);

  const [suggestedPeople, setSuggestedPeople] = useState<any[]>([]);
  const [suggestedCommunities, setSuggestedCommunities] = useState<any[]>([]);

  const supabase = createClient();

  useEffect(() => { setQuery(initialQuery); }, [initialQuery]);

  useEffect(() => {
    if (query.trim() || filter !== "reviews") {
      setTopWeekReviews([]);
      setTopWeekLoading(false);
      return;
    }
    setTopWeekLoading(true);
    void fetch("/api/reviews/top-week")
      .then((res) => res.json())
      .then((data) => setTopWeekReviews(data.reviews || []))
      .catch(() => setTopWeekReviews([]))
      .finally(() => setTopWeekLoading(false));
  }, [query, filter]);

  useEffect(() => {
    if (query.trim()) return;
    if (filter === "people") {
      supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url, bio, is_private")
        .eq("is_private", false)
        .limit(40)
        .then(({ data, error }) => {
          if (error) {
            supabase
              .from("profiles")
              .select("id, username, display_name, avatar_url, bio")
              .limit(40)
              .then(({ data: fallback }) => setSuggestedPeople(shuffle(fallback || [])));
            return;
          }
          setSuggestedPeople(shuffle(data || []));
        });
      return;
    }
    if (filter === "communities") {
      supabase
        .from("communities")
        .select("id, name, description, is_public, title_name, media_type")
        .eq("is_public", true)
        .limit(40)
        .then(({ data, error }) => {
          if (error) {
            supabase
              .from("communities")
              .select("id, name, description, is_public")
              .eq("is_public", true)
              .limit(40)
              .then(({ data: fallback }) => setSuggestedCommunities(shuffle(fallback || [])));
            return;
          }
          setSuggestedCommunities(shuffle(data || []));
        });
      return;
    }
  }, [query, filter]);

  // Search effect
  useEffect(() => {
    if (!query.trim()) {
      setMovieResults([]);
      setPeopleResults([]);
      setCommunityResults([]);
      setReviewResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        if (filter === "all" || filter === "movies") {
          const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
          const data = await res.json();
          setMovieResults((data.results || []).filter((r: any) => r.media_type === "movie" || r.media_type === "tv"));
        } else setMovieResults([]);

        if (filter === "all" || filter === "people") {
          const primary = await supabase
            .from("profiles")
            .select("id, username, display_name, avatar_url, bio, is_private")
            .or(`username.ilike.%${query}%,display_name.ilike.%${query}%`)
            .limit(20);
          if (primary.error) {
            const fallback = await supabase
              .from("profiles")
              .select("id, username, display_name, avatar_url, bio")
              .or(`username.ilike.%${query}%,display_name.ilike.%${query}%`)
              .limit(20);
            setPeopleResults(fallback.data || []);
          } else {
            setPeopleResults(primary.data || []);
          }
        } else setPeopleResults([]);

        if (filter === "all" || filter === "communities") {
          const primary = await supabase
            .from("communities")
            .select("id, name, description, is_public, title_name, media_type")
            .ilike("name", `%${query}%`)
            .limit(20);
          if (primary.error) {
            const fallback = await supabase
              .from("communities")
              .select("id, name, description, is_public")
              .ilike("name", `%${query}%`)
              .limit(20);
            setCommunityResults(fallback.data || []);
          } else {
            setCommunityResults(primary.data || []);
          }
        } else setCommunityResults([]);

        if (filter === "all" || filter === "reviews") {
          const scope = filter === "reviews" ? "&scope=discover" : "";
          const res = await fetch(
            `/api/reviews/search?q=${encodeURIComponent(query)}${scope}`
          );
          const data = await res.json();
          setReviewResults(data.reviews || []);
        } else setReviewResults([]);
      } catch (e) { console.error(e); }
      finally { setLoading(false); }
    }, 350);
    return () => clearTimeout(timer);
  }, [query, filter]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-bold mb-2">Discover</h1>
      <p className="text-[var(--text-secondary)] mb-6">Search movies, TV shows, people, communities, and reviews</p>

      <div className="relative mb-6">
        <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--text-muted)] pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            filter === "people"
              ? "Search people..."
              : filter === "communities"
                ? "Search communities..."
                : filter === "reviews"
                  ? "Search reviews by text or username..."
                  : filter === "movies"
                    ? "Search movies and TV..."
                    : "Search anything..."
          }
          className="search-input-icon w-full bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-primary)] rounded-lg py-3.5 pr-4 text-lg focus:outline-none focus:border-[var(--gold)] placeholder:text-[var(--text-muted)]"
          autoFocus
        />
      </div>

      <div className="flex flex-wrap gap-2 mb-8">
        {([
          { id: "all", label: "All" },
          { id: "movies", label: "Movies & TV" },
          { id: "people", label: "People" },
          { id: "communities", label: "Communities" },
          { id: "reviews", label: "Reviews" },
        ] as const).map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`px-4 py-2 text-sm rounded-full border transition-colors ${
              filter === f.id
                ? "bg-[var(--gold)] text-[#0a0c12] border-[var(--gold)] font-medium"
                : "border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--gold)] hover:text-[var(--gold)]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {!query && filter === "people" && (
        <section>
          <h2 className="text-sm text-[var(--text-muted)] uppercase tracking-wider mb-5">People</h2>
          {suggestedPeople.length === 0 ? (
            <p className="text-[var(--text-muted)] text-sm">No public profiles yet.</p>
          ) : (
            <PeopleList people={suggestedPeople} />
          )}
        </section>
      )}

      {!query && filter === "communities" && (
        <section>
          <h2 className="text-sm text-[var(--text-muted)] uppercase tracking-wider mb-5">Communities</h2>
          {suggestedCommunities.length === 0 ? (
            <p className="text-[var(--text-muted)] text-sm">No public communities yet.</p>
          ) : (
            <CommunityList communities={suggestedCommunities} />
          )}
        </section>
      )}

      {!query && filter === "reviews" && (
        <section>
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <span className="w-1 h-5 bg-[var(--gold)] rounded-full"></span>
            Top 10 reviews this week
          </h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-xl mb-6">
            Ranked by likes, then comments. Search above for more. Private accounts only appear if you follow them.
          </p>
          {topWeekLoading ? (
            <p className="text-[var(--text-muted)] text-sm">Loading...</p>
          ) : topWeekReviews.length === 0 ? (
            <p className="text-[var(--text-muted)] text-sm">No reviews this week yet.</p>
          ) : (
            <ReviewResultsList reviews={topWeekReviews} showEngagement />
          )}
        </section>
      )}

      {!query && filter !== "people" && filter !== "communities" && filter !== "reviews" && (
        <div className="mb-10">
          <PersonalizedSpotlight />
          <TopTenRightNow />
          <DiscoverCatalog variant="discover" initialFeed={initialFeed} />
        </div>
      )}

      {loading && <p className="text-center text-[var(--text-muted)] py-8">Searching...</p>}

      {!loading && query && (
        <div className="space-y-8">
          {(filter === "all" || filter === "movies") && movieResults.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
                <span className="w-1 h-5 bg-[var(--gold)] rounded-full"></span> Movies & TV
              </h2>
              <div className="space-y-3">
                {movieResults.map((item) => {
                  const title = item.title || item.name;
                  const year = (item.release_date || item.first_air_date || "").slice(0, 4);
                  const poster = posterUrl(item.poster_path, "w185");
                  return (
                    <Link key={`${item.media_type}-${item.id}`} href={`/title/${item.media_type}/${item.id}`}
                      className="cinema-card p-4 flex gap-4 items-start hover:border-[var(--border-gold)] transition-colors block">
                      <div className="w-14 h-20 bg-[var(--bg-elevated)] rounded flex-shrink-0 overflow-hidden">
                        {poster ? <img src={poster} alt={title} className="w-full h-full object-cover" /> :
                          <div className="w-full h-full flex items-center justify-center text-[10px] text-[var(--text-muted)] uppercase">{item.media_type}</div>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold truncate">{title}</h3>
                        <p className="text-sm text-[var(--text-muted)]">{year} · {item.media_type}</p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {(filter === "all" || filter === "people") && peopleResults.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
                <span className="w-1 h-5 bg-[var(--gold)] rounded-full"></span> People
              </h2>
              <PeopleList people={peopleResults} />
            </section>
          )}

          {(filter === "all" || filter === "communities") && communityResults.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
                <span className="w-1 h-5 bg-[var(--gold)] rounded-full"></span> Communities
              </h2>
              <CommunityList communities={communityResults} />
            </section>
          )}

          {(filter === "all" || filter === "reviews") && reviewResults.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
                <span className="w-1 h-5 bg-[var(--gold)] rounded-full"></span> Reviews
              </h2>
              <ReviewResultsList reviews={reviewResults} />
            </section>
          )}

          {movieResults.length === 0 &&
            peopleResults.length === 0 &&
            communityResults.length === 0 &&
            reviewResults.length === 0 && (
            <p className="text-center text-[var(--text-muted)] py-12">No results found for “{query}”</p>
          )}
        </div>
      )}
    </div>
  );
}

function parseDiscoverFeed(value: string | null): DiscoverFeedMode {
  if (value === "trending" || !value) return "trending";
  if (DISCOVER_GENRES.some((g) => g.slug === value)) return value as DiscoverGenreSlug;
  return "trending";
}

function shuffle<T>(items: T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function PeopleList({ people }: { people: any[] }) {
  return (
    <div className="space-y-3">
      {people.map((person) => (
        <Link key={person.id} href={`/profile/${person.username || person.id}`}
          className="cinema-card p-4 flex gap-4 items-center hover:border-[var(--border-gold)] transition-colors block">
          <Avatar url={person.avatar_url} name={displayName(person)} size={48} />
          <div>
            <h3 className="font-semibold">{displayName(person)}</h3>
            {person.username && <p className="text-sm text-[var(--text-muted)]">@{person.username}</p>}
            {person.is_private && <p className="text-xs text-gold">Private account</p>}
          </div>
        </Link>
      ))}
    </div>
  );
}

function ReviewResultsList({
  reviews,
  showEngagement = false,
}: {
  reviews: any[];
  showEngagement?: boolean;
}) {
  return (
    <div className="space-y-3">
      {reviews.map((row) => (
        <Link
          key={row.id}
          href={`/title/${row.media_type}/${row.tmdb_id}#review-${row.id}`}
          className="review-card-link cinema-card p-4 flex gap-4 items-start hover:border-[var(--border-gold)] transition-colors block"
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
                by <span className="text-gold">{displayName(row.author)}</span>
                {row.author.username ? ` @${row.author.username}` : ""}
              </p>
            )}
            <p className="text-xs text-gold mb-1">★ {Number(row.rating).toFixed(1)}</p>
            <ReviewSpoilerPreview body={row.body} containsSpoilers={row.contains_spoilers} />
            <p className="text-xs text-[var(--text-muted)] mt-2">
              {row.created_at ? (
                <time dateTime={row.created_at}>{formatPostedAt(row.created_at)}</time>
              ) : null}
              {showEngagement && row.created_at ? " · " : null}
              {showEngagement ? (
                <>
                {(row.likeCount ?? 0)} {(row.likeCount ?? 0) === 1 ? "like" : "likes"}
                {" · "}
                {row.replyCount ?? 0} {(row.replyCount ?? 0) === 1 ? "comment" : "comments"}
                </>
              ) : null}
            </p>
          </div>
        </Link>
      ))}
    </div>
  );
}

function CommunityList({ communities }: { communities: any[] }) {
  return (
    <div className="space-y-3">
      {communities.map((c) => (
        <Link key={c.id} href={`/communities/${c.id}`}
          className="cinema-card p-4 hover:border-[var(--border-gold)] transition-colors block">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-semibold">{c.name}</h3>
            <span className={`text-xs px-2 py-0.5 rounded ${c.is_public ? "bg-[var(--blue-mid)]" : "bg-[var(--gold-glow)] text-gold"}`}>
              {c.is_public ? "Public" : "Private"}
            </span>
          </div>
          {c.title_name && (
            <p className="text-xs text-gold mb-1">About {c.title_name}</p>
          )}
          {c.description && <p className="text-sm text-[var(--text-secondary)] line-clamp-2">{c.description}</p>}
        </Link>
      ))}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="text-center py-20 text-[var(--text-muted)]">Loading...</div>}>
      <SearchContent />
    </Suspense>
  );
}
