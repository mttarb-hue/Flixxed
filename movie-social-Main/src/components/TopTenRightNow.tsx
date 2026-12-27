"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { posterUrl } from "@/lib/tmdb";

const TOP_LIMIT = 10;

export default function TopTenRightNow() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetch(`/api/trending?page=1`)
      .then((res) => res.json())
      .then((data) => setItems((data.results || []).slice(0, TOP_LIMIT)))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <section className="mb-14">
        <h2 className="text-xl font-semibold flex items-center gap-2 mb-5">
          <span className="w-1 h-5 bg-[var(--gold)] rounded-full shrink-0" />
          <span className="text-[var(--text-muted)]">Top Ten movies &amp; shows right now</span>
        </h2>
        <p className="text-sm text-[var(--text-muted)]">Loading…</p>
      </section>
    );
  }

  if (items.length === 0) return null;

  const topTen = items.slice(0, TOP_LIMIT);

  return (
    <section className="mb-14">
      <h2 className="text-xl font-semibold flex items-center gap-2 mb-5">
        <span className="w-1 h-5 bg-[var(--gold)] rounded-full shrink-0" />
        Top Ten movies &amp; shows right now
      </h2>
      <div className="grid grid-cols-2 gap-2 max-w-[22rem] mx-auto sm:max-w-none sm:mx-0 sm:grid-cols-5 sm:gap-4">
        {topTen.map((item, index) => {
          const mediaType = item.media_type === "tv" ? "tv" : "movie";
          const name = item.title || item.name;
          const poster = posterUrl(item.poster_path, "w342");
          return (
            <Link
              key={`${mediaType}-${item.id}`}
              href={`/title/${mediaType}/${item.id}`}
              className="cinema-card poster-hover overflow-hidden relative"
            >
              <div className="aspect-[2/3] bg-[var(--bg-elevated)] relative">
                {poster ? (
                  <img src={poster} alt={name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)] px-2 text-center">
                    {name || "No poster"}
                  </div>
                )}
                <span className="absolute top-2 left-2 w-7 h-7 rounded-full bg-black/75 border border-[var(--border-gold)] text-gold text-xs font-bold flex items-center justify-center">
                  {index + 1}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}