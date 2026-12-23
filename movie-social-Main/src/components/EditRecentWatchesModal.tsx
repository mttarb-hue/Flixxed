"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { posterUrl } from "@/lib/tmdb";

interface WatchItem {
  id: string;
  tmdb_id: number;
  media_type: string;
  title: string | null;
  poster_path: string | null;
}

interface EditRecentWatchesModalProps {
  items: WatchItem[];
  userId: string;
  isPrivate: boolean;
  kind?: "recent" | "favourite";
  onClose: () => void;
  onChanged: () => void;
}

export default function EditRecentWatchesModal({
  items,
  userId,
  isPrivate,
  kind = "recent",
  onClose,
  onChanged,
}: EditRecentWatchesModalProps) {
  const supabase = createClient();
  const [localItems, setLocalItems] = useState(items);
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [privateValue, setPrivateValue] = useState(isPrivate);
  const isFavourite = kind === "favourite";
  const privacyColumn = isFavourite ? "favourite_watches_private" : "recent_watches_private";

  useEffect(() => {
    setLocalItems(items);
    setPrivateValue(isPrivate);
  }, [items, isPrivate]);

  useEffect(() => {
    if (!searchQ.trim()) {
      setSearchResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(searchQ)}`);
      const data = await res.json();
      setSearchResults(
        (data.results || []).filter((r: any) => r.media_type === "movie" || r.media_type === "tv").slice(0, 8)
      );
    }, 300);
    return () => clearTimeout(t);
  }, [searchQ]);

  async function togglePrivate(next: boolean) {
    setError("");
    setPrivateValue(next);
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ [privacyColumn]: next })
      .eq("id", userId);
    if (updateError) {
      setPrivateValue(!next);
      setError(
        updateError.message.includes(privacyColumn)
          ? isFavourite
            ? "Private favourite watches need supabase-updates-13.sql run in Supabase."
            : "Private recent watches need supabase-updates-10.sql run in Supabase."
          : updateError.message
      );
      return;
    }
    onChanged();
  }

  async function addTitle(item: any) {
    setError("");
    const already = localItems.some(
      (row) => row.tmdb_id === item.id && row.media_type === item.media_type
    );
    if (already) {
      setError("Already added");
      return;
    }

    if (isFavourite && localItems.length >= 3) {
      setError("You can only have up to 3 favourite watches.");
      return;
    }

    const { data: existing } = await supabase
      .from("watched")
      .select("id, is_favourite")
      .eq("user_id", userId)
      .eq("tmdb_id", item.id)
      .eq("media_type", item.media_type)
      .maybeSingle();

    if (!isFavourite && existing?.is_favourite) {
      setError("That title is already in favourites.");
      return;
    }

    const payload = {
      user_id: userId,
      tmdb_id: item.id,
      media_type: item.media_type,
      title: item.title || item.name,
      poster_path: item.poster_path,
      is_favourite: isFavourite,
    };

    const query = existing
      ? supabase.from("watched").update(payload).eq("id", existing.id).select("*").single()
      : supabase.from("watched").insert(payload).select("*").single();
    const { data, error: saveError } = await query;

    if (saveError) {
      setError(saveError.message);
      return;
    }

    setLocalItems((current) => [data, ...current]);
    setSearchQ("");
    setSearchResults([]);
    onChanged();
  }

  async function removeTitle(item: WatchItem) {
    setError("");
    const { error: deleteError } = await supabase
      .from("watched")
      .delete()
      .eq("id", item.id)
      .eq("user_id", userId);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    setLocalItems((current) => current.filter((row) => row.id !== item.id));
    onChanged();
  }

  return (
    <div className="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="cinema-card p-6 w-full max-w-lg max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">Edit collection</h3>
          <button onClick={onClose} className="text-2xl text-[var(--text-muted)] hover:text-white">×</button>
        </div>

        {error && <p className="text-red-400 text-sm mb-3">{error}</p>}

        <label className="flex items-center gap-3 text-sm mb-5">
          <input
            type="checkbox"
            checked={privateValue}
            onChange={(e) => void togglePrivate(e.target.checked)}
          />
          Private collection — only you can see these movies and TV shows
        </label>

        <label className="block text-sm text-[var(--text-secondary)] mb-1">Add a movie or TV show</label>
        <input
          className="cinema-input mb-3"
          placeholder="Search movies or TV shows..."
          value={searchQ}
          onChange={(e) => setSearchQ(e.target.value)}
        />
        {searchResults.length > 0 && (
          <div className="space-y-2 max-h-40 overflow-y-auto mb-5">
            {searchResults.map((item) => (
              <button
                key={`${item.media_type}-${item.id}`}
                onClick={() => void addTitle(item)}
                className="w-full flex items-center gap-3 p-2 rounded hover:bg-[var(--bg-elevated)] text-left"
              >
                <div className="w-10 h-14 bg-[var(--bg-elevated)] rounded overflow-hidden flex-shrink-0">
                  {item.poster_path && (
                    <img src={posterUrl(item.poster_path, "w185") || ""} alt="" className="w-full h-full object-cover" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-medium">{item.title || item.name}</p>
                  <p className="text-xs text-[var(--text-muted)] capitalize">{item.media_type}</p>
                </div>
              </button>
            ))}
          </div>
        )}

        <p className="text-sm text-[var(--text-secondary)] mb-2">Titles in this collection</p>
        <div className="space-y-2 mb-5">
          {localItems.length === 0 && (
            <p className="text-sm text-[var(--text-muted)]">Nothing saved here yet.</p>
          )}
          {localItems.map((item) => (
            <div key={item.id} className="flex items-center gap-3 p-2 rounded bg-[var(--bg-elevated)]">
              <div className="w-10 h-14 bg-[var(--bg-card)] rounded overflow-hidden flex-shrink-0">
                {item.poster_path && (
                  <img src={posterUrl(item.poster_path, "w185") || ""} alt="" className="w-full h-full object-cover" />
                )}
              </div>
              <p className="text-sm flex-1 min-w-0 truncate">{item.title || `${item.media_type} #${item.tmdb_id}`}</p>
              <button
                onClick={() => void removeTitle(item)}
                className="text-xs text-red-400 hover:underline"
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button onClick={onClose} className="btn-outline-gold text-sm">Done</button>
        </div>
      </div>
    </div>
  );
}
