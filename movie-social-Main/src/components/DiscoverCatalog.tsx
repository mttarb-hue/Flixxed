"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DISCOVER_GENRES, type DiscoverGenreSlug } from "@/lib/discoverGenres";
import TitlePosterGrid from "@/components/TitlePosterGrid";
import type { DiscoverCertFilter, DiscoverSort } from "@/lib/tmdbDiscover";

export type DiscoverFeedMode = "trending" | DiscoverGenreSlug;

interface DiscoverCatalogProps {
  variant?: "discover" | "home";
  initialFeed?: DiscoverFeedMode;
}

const HOME_GRID_LIMIT = 12;

export default function DiscoverCatalog({ variant = "discover", initialFeed = "trending" }: DiscoverCatalogProps) {
  const router = useRouter();
  const [feed, setFeed] = useState<DiscoverFeedMode>(initialFeed);

  useEffect(() => {
    setFeed(initialFeed);
  }, [initialFeed]);

  const [items, setItems] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sort, setSort] = useState<DiscoverSort>("popularity");
  const [cert, setCert] = useState<DiscoverCertFilter>("all");
  const [year, setYear] = useState("");
  const loaderRef = useRef<HTMLDivElement>(null);

  const isDiscoverPage = variant === "discover";

  const filterQuery = useCallback(() => {
    const params = new URLSearchParams();
    if (sort !== "popularity") params.set("sort", sort);
    if (cert !== "all") params.set("cert", cert);
    if (year.trim()) params.set("year", year.trim());
    const qs = params.toString();
    return qs ? `&${qs}` : "";
  }, [cert, sort, year]);

  const loadFeed = useCallback(
    async (mode: DiscoverFeedMode, pageNum: number, append: boolean) => {
      if (pageNum === 1) setLoading(true);
      else setLoadingMore(true);
      try {
        const base =
          mode === "trending"
            ? `/api/discover?mode=trending&page=${pageNum}`
            : `/api/discover?genre=${encodeURIComponent(mode)}&page=${pageNum}`;
        const res = await fetch(`${base}${filterQuery()}`);
        const data = await res.json();
        const results = data.results || [];
        setItems((prev) => (append ? [...prev, ...results] : results));
        setHasMore(pageNum < (data.total_pages || 1) && results.length > 0);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [filterQuery]
  );

  useEffect(() => {
    setPage(1);
    void loadFeed(feed, 1, false);
  }, [feed, loadFeed]);

  useEffect(() => {
    if (!isDiscoverPage || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingMore && !loading && hasMore) {
          const next = page + 1;
          setPage(next);
          void loadFeed(feed, next, true);
        }
      },
      { rootMargin: "300px" }
    );

    if (loaderRef.current) observer.observe(loaderRef.current);
    return () => observer.disconnect();
  }, [feed, hasMore, isDiscoverPage, loadFeed, loading, loadingMore, page]);

  function selectFeed(mode: DiscoverFeedMode) {
    setFeed(mode);
    const params = new URLSearchParams();
    if (mode !== "trending") params.set("feed", mode);
    const qs = params.toString();
    if (isDiscoverPage) {
      router.replace(qs ? `/search?${qs}` : "/search", { scroll: false });
    }
  }

  const sectionTitle =
    feed === "trending"
      ? "Trending"
      : `${DISCOVER_GENRES.find((g) => g.slug === feed)?.label || "Genre"} picks`;

  const seeMoreHref = feed === "trending" ? "/search" : `/search?feed=${feed}`;

  return (
    <section>
      <h2 className="text-xl font-semibold flex items-center gap-2 mb-5">
        <span className="w-1 h-5 bg-[var(--gold)] rounded-full" />
        Discover
      </h2>

      <div className="flex flex-wrap gap-2 mb-3">
        <FeedChip active={feed === "trending"} onClick={() => selectFeed("trending")} label="Trending" />
        {DISCOVER_GENRES.map((genre) => (
          <FeedChip
            key={genre.slug}
            active={feed === genre.slug}
            onClick={() => selectFeed(genre.slug)}
            label={genre.label}
            compact
          />
        ))}
      </div>

      <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
        <p className="text-sm text-[var(--text-muted)] uppercase tracking-wider">{sectionTitle}</p>
        <div className="flex items-center gap-2 ml-auto">
          {isDiscoverPage && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setFilterOpen((open) => !open)}
                className="text-sm px-3 py-1.5 rounded border border-[var(--border)] hover:border-[var(--gold)] hover:text-gold transition-colors"
              >
                Filter
              </button>
              {filterOpen && (
                <div className="absolute right-0 top-full mt-2 z-20 cinema-card p-4 w-64 space-y-3 shadow-xl border border-[var(--border-gold)]">
                  <div>
                    <p className="text-xs text-[var(--text-muted)] mb-1">Sort</p>
                    <select
                      className="cinema-input text-sm"
                      value={sort}
                      onChange={(e) => setSort(e.target.value as DiscoverSort)}
                    >
                      <option value="popularity">Popular</option>
                      <option value="title">A–Z</option>
                      <option value="year">Newest year</option>
                    </select>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--text-muted)] mb-1">Rating</p>
                    <select
                      className="cinema-input text-sm"
                      value={cert}
                      onChange={(e) => setCert(e.target.value as DiscoverCertFilter)}
                    >
                      <option value="all">All</option>
                      <option value="g">G</option>
                      <option value="pg">PG</option>
                      <option value="pg13">PG-13 / 12</option>
                      <option value="15">15 (UK)</option>
                      <option value="r">R</option>
                    </select>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--text-muted)] mb-1">Year</p>
                    <input
                      className="cinema-input text-sm"
                      placeholder="e.g. 2015"
                      inputMode="numeric"
                      value={year}
                      onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
          {!isDiscoverPage && (
            <Link href={seeMoreHref} className="text-sm text-gold hover:underline shrink-0">
              See more →
            </Link>
          )}
        </div>
      </div>

      {loading && items.length === 0 ? (
        <p className="text-center text-[var(--text-muted)] text-sm py-10">Loading titles…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)] py-8">Nothing to show for this filter.</p>
      ) : (
        <>
          <TitlePosterGrid
            items={items}
            posterSize={variant === "home" ? "w342" : "w500"}
            limit={isDiscoverPage ? undefined : HOME_GRID_LIMIT}
            className={
              variant === "home"
                ? "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4"
                : "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 gap-5"
            }
          />

          {isDiscoverPage && (
            <div ref={loaderRef} className="py-10 text-center text-[var(--text-muted)] text-sm">
              {loadingMore ? "Loading more…" : hasMore ? "Scroll for more" : items.length > 0 ? "" : "Loading…"}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function FeedChip({
  active,
  onClick,
  label,
  compact,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"} rounded-full border transition-colors ${
        active
          ? "bg-[var(--gold)] text-[#0a0c12] border-[var(--gold)] font-medium"
          : "border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--gold)] hover:text-[var(--gold)]"
      }`}
    >
      {label}
    </button>
  );
}