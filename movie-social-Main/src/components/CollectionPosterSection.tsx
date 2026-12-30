"use client";

import { useState } from "react";
import Link from "next/link";
import { posterUrl } from "@/lib/tmdb";
import { formatPostedAt } from "@/lib/formatPostedAt";

export const COLLECTION_POSTER_PREVIEW_LIMIT = 5;

export type CollectionPosterItem = {
  id: string;
  tmdb_id: number;
  media_type: string;
  poster_path?: string | null;
  title?: string | null;
  created_at?: string | null;
};

interface CollectionPosterSectionProps {
  title: React.ReactNode;
  items: CollectionPosterItem[];
  emptyMessage?: string;
  headerAction?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  /** Show plain date/time under each poster (profile logged items). */
  showLoggedDate?: boolean;
}

export default function CollectionPosterSection({
  title,
  items,
  emptyMessage = "Nothing here yet.",
  headerAction,
  footer,
  className = "mb-10",
  showLoggedDate = false,
}: CollectionPosterSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const needsCollapse = items.length > COLLECTION_POSTER_PREVIEW_LIMIT;
  const visible =
    needsCollapse && !expanded ? items.slice(0, COLLECTION_POSTER_PREVIEW_LIMIT) : items;

  return (
    <section className={className}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-xl font-semibold flex items-center gap-2 min-w-0">
          <span className="w-1 h-5 bg-[var(--gold)] rounded-full shrink-0" />
          <span className="truncate">{title}</span>
        </h2>
        <div className="flex items-center gap-3 shrink-0">
          {needsCollapse && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="text-sm text-gold hover:underline"
            >
              {expanded ? "See less" : "See more →"}
            </button>
          )}
          {headerAction}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-[var(--text-muted)] text-sm">{emptyMessage}</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {visible.map((item) => {
            const loggedStamp = showLoggedDate ? formatPostedAt(item.created_at) : "";
            return (
              <div key={item.id} className="flex flex-col min-w-0">
                <Link
                  href={`/title/${item.media_type}/${item.tmdb_id}`}
                  className="cinema-card poster-hover overflow-hidden"
                  title={item.title || undefined}
                >
                  <div className="aspect-[2/3] bg-[var(--bg-elevated)] relative">
                    {item.poster_path ? (
                      <img
                        src={posterUrl(item.poster_path, "w342") || ""}
                        alt={item.title || ""}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)] px-2 text-center">
                        {item.title || "No poster"}
                      </div>
                    )}
                  </div>
                </Link>
                {loggedStamp ? (
                  <p className="mt-2 text-[11px] leading-snug text-[var(--text-muted)]">{loggedStamp}</p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {footer && <div className="mt-4">{footer}</div>}
    </section>
  );
}