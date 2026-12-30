import type { SupabaseClient } from "@supabase/supabase-js";

export const LIKES_COLLECTION_SLUG = "likes";

export const DEFAULT_COLLECTIONS = [
  { name: "Currently watching", slug: "currently_watching", is_default: true, can_delete: false },
  { name: "To be watched", slug: "to_be_watched", is_default: true, can_delete: true },
  { name: "Likes", slug: LIKES_COLLECTION_SLUG, is_default: true, can_delete: false },
] as const;

export async function ensureDefaultCollections(supabase: SupabaseClient, userId: string) {
  const { data: existing } = await supabase
    .from("collections")
    .select("slug")
    .eq("user_id", userId);

  const rows = existing || [];
  const slugs = new Set(rows.map((row: { slug: string }) => row.slug));
  const toInsert = [];

  // Currently watching cannot be deleted, so restore it if missing.
  if (!slugs.has("currently_watching")) {
    toInsert.push({
      user_id: userId,
      name: "Currently watching",
      slug: "currently_watching",
      is_default: true,
      can_delete: false,
    });
  }

  if (!slugs.has(LIKES_COLLECTION_SLUG)) {
    toInsert.push({
      user_id: userId,
      name: "Likes",
      slug: LIKES_COLLECTION_SLUG,
      is_default: true,
      can_delete: false,
    });
  }

  // To be watched is a default the user may delete. Only create it for brand-new libraries.
  if (rows.length === 0 && !slugs.has("to_be_watched")) {
    toInsert.push({
      user_id: userId,
      name: "To be watched",
      slug: "to_be_watched",
      is_default: true,
      can_delete: true,
    });
  }

  if (toInsert.length === 0) return;
  await supabase.from("collections").insert(toInsert);
}

export function slugifyCollectionName(name: string) {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 40);
  return base || `collection_${Date.now()}`;
}
