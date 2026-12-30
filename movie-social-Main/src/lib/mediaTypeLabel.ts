export function mediaTypeLabel(mediaType: string): string {
  if (mediaType === "tv") return "TV Show";
  return "Movie";
}

export function greetingFirstName(
  profile: { display_name?: string | null; username?: string | null } | null | undefined
): string {
  const raw = profile?.display_name?.trim() || profile?.username?.trim();
  if (!raw) return "";
  return raw.split(/\s+/)[0] || "";
}