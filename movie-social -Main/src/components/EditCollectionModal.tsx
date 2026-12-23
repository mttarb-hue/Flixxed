"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { posterUrl } from "@/lib/tmdb";
import ConfirmDialog from "@/components/ConfirmDialog";

interface Collection {
  id: string;
  name: string;
  slug: string;
  can_delete: boolean;
  is_default: boolean;
  is_private?: boolean;
}

interface CollectionItem {
  id: string;
  tmdb_id: number;
  media_type: string;
  title: string | null;
  poster_path: string | null;
}

interface EditCollectionModalProps {
  collection: Collection;
  items: CollectionItem[];
  userId: string;
  onClose: () => void;
  onChanged: () => void;
}

export default function EditCollectionModal({
  collection,
  items,
  userId,
  onClose,
  onChanged,
}: EditCollectionModalProps) {
  const supabase = createClient();
  const [name, setName] = useState(collection.name);
  const [localItems, setLocalItems] = useState(items);
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isPrivate, setIsPrivate] = useState(!!collection.is_private);

  useEffect(() => {
    setName(collection.name);
    setLocalItems(items);
    setIsPrivate(!!collection.is_private);
  }, [collection, items]);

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
    setIsPrivate(next);
    const { error: updateError } = await supabase
      .from("collections")
      .update({ is_private: next })
      .eq("id", collection.id)
      .eq("user_id", userId);
    if (updateError) {
      setIsPrivate(!next);
      setError(updateError.message.includes("is_private")
        ? "Private collections need supabase-updates-8.sql run in Supabase."
        : updateError.message);
      return;
    }
    onChanged();
  }

  async function renameCollection() {
    const next = name.trim();
    if (!next || next === collection.name) return;
    setSavingName(true);
    setError("");
    const { error: updateError } = await supabase
      .from("collections")
      .update({ name: next })
      .eq("id", collection.id)
      .eq("user_id", userId);
    setSavingName(false);
    if (updateError) {
      setError(updateError.message);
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

    const { data, error: insertError } = await supabase
      .from("collection_items")
      .insert({
        collection_id: collection.id,
        user_id: userId,
        tmdb_id: item.id,
        media_type: item.media_type,
        title: item.title || item.name,
        poster_path: item.poster_path,
      })
      .select("*")
      .single();

    if (insertError) {
      setError(insertError.message);
      return;
    }

    setLocalItems((current) => [data, ...current]);
    setSearchQ("");
    setSearchResults([]);
    onChanged();
  }

  async function removeTitle(item: CollectionItem) {
    setError("");
    const { error: deleteError } = await supabase
      .from("collection_items")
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

  async function deleteCollection() {
    if (!collection.can_delete) return;
    const { error: deleteError } = await supabase
      .from("collections")
      .delete()
      .eq("id", collection.id)
      .eq("user_id", userId);
    if (deleteError) {
      setError(deleteError.message);
      setConfirmDelete(false);
      return;
    }
    setConfirmDelete(false);
    onChanged();
    onClose();
  }

  return (
    <>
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

          <label className="block text-sm text-[var(--text-secondary)] mb-1">Rename</label>
          <div className="flex gap-2 mb-5">
            <input
              className="cinema-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button
              onClick={() => void renameCollection()}
              disabled={savingName || !name.trim() || name.trim() === collection.name}
              className="btn-gold text-sm"
            >
              Save
            </button>
          </div>

          <label className="flex items-center gap-3 text-sm mb-5">
            <input
              type="checkbox"
              checked={isPrivate}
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

          <div className="flex items-center justify-between gap-3">
            {collection.can_delete ? (
              <button
                onClick={() => setConfirmDelete(true)}
                className="text-sm text-red-400 hover:underline"
              >
                Delete collection
              </button>
            ) : (
              <span />
            )}
            <button onClick={onClose} className="btn-outline-gold text-sm">Done</button>
          </div>
        </div>
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title="Are you sure you want to delete this collection?"
          confirmLabel="Delete"
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => void deleteCollection()}
        />
      )}
    </>
  );
}
