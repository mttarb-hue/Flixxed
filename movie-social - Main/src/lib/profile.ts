export const PROFILE_UPDATED_EVENT = "flixxed:profile-updated";

export function emitProfileUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
  }
}

export function profileHref(profile: { id: string; username?: string | null }) {
  return `/profile/${profile.username || profile.id}`;
}

export function displayName(profile: {
  display_name?: string | null;
  username?: string | null;
} | null | undefined) {
  return profile?.display_name || profile?.username || "User";
}

/** Username for report forms (never display name) */
export function reportUsername(profile: { username?: string | null } | null | undefined) {
  const name = profile?.username?.trim();
  return name || "";
}
