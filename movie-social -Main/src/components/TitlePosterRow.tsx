import Link from "next/link";
import { posterUrl } from "@/lib/tmdb";

interface TitlePosterRowProps {
  items: any[];
  posterSize?: "w342" | "w500";
}

export default function TitlePosterRow({ items, posterSize = "w342" }: TitlePosterRowProps) {
  if (items.length === 0) return null;

  return (
    <div className="flex gap-4 overflow-x-auto pb-2 -mx-1 px-1 scroll-smooth">
      {items.map((item) => {
        const mediaType = item.media_type === "tv" ? "tv" : "movie";
        const title = item.title || item.name;
        const poster = posterUrl(item.poster_path, posterSize);
        return (
          <Link
            key={`${mediaType}-${item.id}`}
            href={`/title/${mediaType}/${item.id}`}
            className="cinema-card poster-hover overflow-hidden flex-shrink-0 w-36 sm:w-40"
          >
            <div className="aspect-[2/3] bg-[var(--bg-elevated)] relative">
              {poster ? (
                <img src={poster} alt={title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)]">No poster</div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-2">
                <p className="text-xs font-medium leading-tight line-clamp-2">{title}</p>
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}