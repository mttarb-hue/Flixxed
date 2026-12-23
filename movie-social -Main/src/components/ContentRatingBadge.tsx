import { pickMovieCertifications, pickTvCertifications } from "@/lib/contentRatings";

function CertIcon({ label }: { label: string }) {
  return (
    <span
      className="inline-flex items-center justify-center min-w-[2rem] px-1.5 py-0.5 rounded border border-[var(--border-gold)] bg-[var(--bg-elevated)] text-[10px] font-bold text-gold leading-none"
      aria-hidden
    >
      {label}
    </span>
  );
}

export default function ContentRatingBadge({
  mediaType,
  releaseDates,
  contentRatings,
}: {
  mediaType: "movie" | "tv";
  releaseDates?: unknown;
  contentRatings?: unknown;
}) {
  const dual =
    mediaType === "movie"
      ? pickMovieCertifications(releaseDates)
      : pickTvCertifications(contentRatings);

  if (!dual) return null;

  const parts = dual.label.includes("/") ? dual.label.split("/") : [dual.label];

  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)]">
      {parts.length === 1 ? (
        <CertIcon label={parts[0]} />
      ) : (
        <>
          <CertIcon label={parts[0]} />
          <span className="text-[var(--text-muted)]">/</span>
          <CertIcon label={parts[1]} />
        </>
      )}
    </span>
  );
}