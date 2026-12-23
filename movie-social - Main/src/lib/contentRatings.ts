export interface DualCertification {
  label: string;
  us?: string | null;
  gb?: string | null;
}

const US_ICONS: Record<string, string> = {
  G: "G",
  PG: "PG",
  "PG-13": "PG-13",
  R: "R",
  "NC-17": "NC-17",
};

function normalizeUs(cert: string | null | undefined) {
  if (!cert) return null;
  const t = cert.trim().toUpperCase();
  if (t === "PG13") return "PG-13";
  if (t === "NC17") return "NC-17";
  return t;
}

function normalizeGb(cert: string | null | undefined) {
  if (!cert) return null;
  const t = cert.trim().toUpperCase();
  if (t === "12A") return "12A";
  return t;
}

export function formatUsGbCert(usRaw: string | null | undefined, gbRaw: string | null | undefined) {
  const us = normalizeUs(usRaw);
  const gb = normalizeGb(gbRaw);
  if (!us && !gb) return null;
  if (us && gb) {
    if (us === gb) return { label: us, us, gb };
    if (us === "PG" && gb === "PG") return { label: "PG", us, gb };
    if (us === "PG-13" && (gb === "12" || gb === "12A")) return { label: `${us}/${gb === "12A" ? "12" : gb}`, us, gb };
    return { label: `${us}/${gb}`, us, gb };
  }
  const single = us || gb;
  return { label: single!, us, gb };
}

export function pickMovieCertifications(releaseDates: any) {
  const results = releaseDates?.results || [];
  const usEntry = results.find((r: any) => r.iso_3166_1 === "US");
  const gbEntry = results.find((r: any) => r.iso_3166_1 === "GB");
  const us =
    usEntry?.release_dates?.find((d: any) => d.certification)?.certification || null;
  const gb =
    gbEntry?.release_dates?.find((d: any) => d.certification)?.certification || null;
  return formatUsGbCert(us, gb);
}

export function pickTvCertifications(contentRatings: any) {
  const results = contentRatings?.results || [];
  const us = results.find((r: any) => r.iso_3166_1 === "US")?.rating;
  const gb = results.find((r: any) => r.iso_3166_1 === "GB")?.rating;
  return formatUsGbCert(us, gb);
}

export { US_ICONS };