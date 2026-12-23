import Link from "next/link";
import { posterUrl } from "@/lib/tmdb";

interface TitlePosterGridProps {
  items: any[];
  posterSize?: "w342" | "w500";
  className?: string;
  limit?: number;
}

export default function TitlePosterGrid({
  items,
  posterSize = "w500",
  className = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 gap-5",
  limit,
}: TitlePosterGridProps) {
  const visible = limit ? items.slice(0, limit) : items;

  return (
    <div className={className}>
      {visible.map((item) => {
        const mediaType = item.media_type === "tv" ? "tv" : "movie";
        const title = item.title || item.name;
        const poster = posterUrl(item.poster_path, posterSize);
        return (
          <Link
            key={`${mediaType}-${item.id}`}
            href={`/title/${mediaType}/${item.id}`}
            className="cinema-card poster-hover overflow-hidden group"
          >
            <div className="aspect-[2/3] bg-[var(--bg-elevated)] relative">
              {poster ? (
                <img src={poster} alt={title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)]">No poster</div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-3">
                <p className="text-sm font-medium leading-tight">{title}</p>
                <p className="text-xs text-[var(--text-muted)] capitalize mt-0.5">{mediaType}</p>
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}