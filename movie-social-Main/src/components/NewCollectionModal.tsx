"use client";

import { useEffect, useState } from "react";
import { posterUrl } from "@/lib/tmdb";

interface DraftTitle {
  tmdb_id: number;
  media_type: string;
  title: string;
  poster_path: string | null;
}

interface NewCollectionModalProps {
  onClose: () => void;
  onCreate: (
    name: string,
    isPrivate: boolean,
    titles: DraftTitle[]
  ) => Promise<string | null>;
}

export default function NewCollectionModal({ onClose, onCreate }: NewCollectionModalProps) {
  const [name, setName] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [titles, setTitles] = useState<DraftTitle[]>([]);
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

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

  function addTitle(item: any) {
    setError("");
    const already = titles.some(
      (row) => row.tmdb_id === item.id && row.media_type === item.media_type
    );
    if (already) {
      setError("Already added");
      return;
    }
    setTitles((current) => [
      {
        tmdb_id: item.id,
        media_type: item.media_type,
        title: item.title || item.name,
        poster_path: item.poster_path,
      },
      ...current,
    ]);
    setSearchQ("");
    setSearchResults([]);
  }

  async function handleCreate() {
    const next = name.trim();
    if (!next) {
      setError("Give the collection a name.");
      return;
    }
    if (titles.length === 0) {
      setError("Add at least 1 movie or TV show before creating the collection.");
      return;
    }
    setSaving(true);
    setError("");
    const createError = await onCreate(next, isPrivate, titles);
    setSaving(false);
    if (createError) setError(createError);
  }

  return (
    <div className="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="cinema-card p-6 w-full max-w-lg max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">Create a collection</h3>
          <button onClick={onClose} className="text-2xl text-[var(--text-muted)] hover:text-white">×</button>
        </div>

        {error && <p className="text-red-400 text-sm mb-3">{error}</p>}

        <label className="block text-sm text-[var(--text-secondary)] mb-1">Name</label>
        <input
          className="cinema-input mb-4"
          placeholder="Collection name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />

        <label className="flex items-center gap-3 text-sm mb-5">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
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
                onClick={() => addTitle(item)}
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
          {titles.length === 0 && (
            <p className="text-sm text-[var(--text-muted)]">Add at least 1 movie or TV show.</p>
          )}
          {titles.map((item) => (
            <div key={`${item.media_type}-${item.tmdb_id}`} className="flex items-center gap-3 p-2 rounded bg-[var(--bg-elevated)]">
              <div className="w-10 h-14 bg-[var(--bg-card)] rounded overflow-hidden flex-shrink-0">
                {item.poster_path && (
                  <img src={posterUrl(item.poster_path, "w185") || ""} alt="" className="w-full h-full object-cover" />
                )}
              </div>
              <p className="text-sm flex-1 min-w-0 truncate">{item.title}</p>
              <button
                onClick={() => setTitles((current) => current.filter((row) => !(row.tmdb_id === item.tmdb_id && row.media_type === item.media_type)))}
                className="text-xs text-red-400 hover:underline"
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-3">
          <button
            onClick={() => void handleCreate()}
            disabled={saving || !name.trim() || titles.length === 0}
            className="btn-gold text-sm flex-1 disabled:opacity-60"
          >
            {saving ? "Creating..." : "Create"}
          </button>
          <button onClick={onClose} className="btn-outline-gold text-sm flex-1">Cancel</button>
        </div>
      </div>
    </div>
  );
}
