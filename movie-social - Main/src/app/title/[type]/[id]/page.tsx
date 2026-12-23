import { Suspense } from "react";
import { getTitle, getWatchProviders, posterUrl } from "@/lib/tmdb";
import TitleClient from "./TitleClient";

async function TitlePageContent({
  params,
}: {
  params: Promise<{ type: string; id: string }>;
}) {
  const { type, id } = await params;
  const mediaType = type === "tv" ? "tv" : "movie";

  const [data, watchProviders] = await Promise.all([
    getTitle(mediaType, id),
    getWatchProviders(mediaType, id),
  ]);

  if (!data) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold mb-4">Title not found</h1>
        <p className="text-[var(--text-muted)]">Could not load this title from TMDB.</p>
      </div>
    );
  }

  const title = data.title || data.name;
  const year = (data.release_date || data.first_air_date || "").slice(0, 4);
  const overview = data.overview || "No overview available.";
  const poster = posterUrl(data.poster_path, "w500");
  const rating = data.vote_average ? data.vote_average.toFixed(1) : null;
  const genres = (data.genres || []).map((g: { name: string }) => g.name).join(", ");

  return (
    <TitleClient
      id={id}
      type={mediaType}
      title={title}
      year={year}
      overview={overview}
      poster={poster}
      tmdbRating={rating}
      genres={genres}
      releaseDates={data.release_dates}
      contentRatings={data.content_ratings}
      watchProviders={watchProviders}
    />
  );
}

export default function TitlePage({
  params,
}: {
  params: Promise<{ type: string; id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto px-4 py-20 text-center text-[var(--text-muted)]">
          Loading title...
        </div>
      }
    >
      <TitlePageContent params={params} />
    </Suspense>
  );
}
