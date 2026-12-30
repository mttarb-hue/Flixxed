"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { posterUrl } from "@/lib/tmdb";
import { ensureDefaultCollections, LIKES_COLLECTION_SLUG, slugifyCollectionName } from "@/lib/collections";
import StarRating from "@/components/StarRating";
import EditCollectionModal from "@/components/EditCollectionModal";
import EditRecentWatchesModal from "@/components/EditRecentWatchesModal";
import NewCollectionModal from "@/components/NewCollectionModal";
import CollectionPosterSection from "@/components/CollectionPosterSection";

interface Profile {
  id: string;
  recent_watches_private?: boolean | null;
  favourite_watches_private?: boolean | null;
}

interface Collection {
  id: string;
  name: string;
  slug: string;
  can_delete: boolean;
  is_default: boolean;
  is_private?: boolean;
}

export default function WatchlistsClient() {
  const supabase = createClient();
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [recentWatches, setRecentWatches] = useState<any[]>([]);
  const [favouriteWatches, setFavouriteWatches] = useState<any[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [collectionItems, setCollectionItems] = useState<Record<string, any[]>>({});
  const [loading, setLoading] = useState(true);
  const [favouriteError, setFavouriteError] = useState("");
  const [showNewCollection, setShowNewCollection] = useState(false);
  const [editingCollection, setEditingCollection] = useState<Collection | null>(null);
  const [editingRecentWatches, setEditingRecentWatches] = useState(false);
  const [editingFavouriteWatches, setEditingFavouriteWatches] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addType, setAddType] = useState<"favourite" | "recent">("favourite");
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedTitle, setSelectedTitle] = useState<any>(null);
  const [addRating, setAddRating] = useState(0);

  useEffect(() => {
    void loadWatchlists();
  }, []);

  useEffect(() => {
    if (!searchQ.trim() || !showAddModal) {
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
  }, [searchQ, showAddModal]);

  async function loadWatchlists() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.push("/auth");
      return;
    }
    setUserId(user.id);
    await ensureDefaultCollections(supabase, user.id);

    const { data: profileData } = await supabase
      .from("profiles")
      .select("id, recent_watches_private, favourite_watches_private")
      .eq("id", user.id)
      .single();
    setProfile(profileData || { id: user.id });

    const { data: watches } = await supabase
      .from("watched")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    setRecentWatches((watches || []).filter((w: any) => !w.is_favourite));
    setFavouriteWatches((watches || []).filter((w: any) => w.is_favourite));

    let { data: cols, error: colsError } = await supabase
      .from("collections")
      .select("id, name, slug, can_delete, is_default, is_private")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });
    if (colsError) {
      const fallback = await supabase
        .from("collections")
        .select("id, name, slug, can_delete, is_default")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true });
      cols = fallback.data;
    }
    setCollections(cols || []);

    if (cols && cols.length > 0) {
      const { data: items } = await supabase
        .from("collection_items")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      const grouped: Record<string, any[]> = {};
      (items || []).forEach((item: any) => {
        grouped[item.collection_id] = grouped[item.collection_id] || [];
        grouped[item.collection_id].push(item);
      });
      setCollectionItems(grouped);
    } else {
      setCollectionItems({});
    }
    setLoading(false);
  }

  async function addWatch() {
    if (!selectedTitle || !userId) return;
    setFavouriteError("");
    const rating = addRating || null;

    if (addType === "favourite" && favouriteWatches.length >= 3) {
      const already = favouriteWatches.some(
        (w) => w.tmdb_id === selectedTitle.id && w.media_type === selectedTitle.media_type
      );
      if (!already) {
        setFavouriteError("You can only have up to 3 favourite watches.");
        return;
      }
    }

    const { data: existing } = await supabase
      .from("watched")
      .select("id")
      .eq("user_id", userId)
      .eq("tmdb_id", selectedTitle.id)
      .eq("media_type", selectedTitle.media_type)
      .maybeSingle();

    const payload = {
      user_id: userId,
      tmdb_id: selectedTitle.id,
      media_type: selectedTitle.media_type,
      rating,
      is_favourite: addType === "favourite",
      title: selectedTitle.title || selectedTitle.name,
      poster_path: selectedTitle.poster_path,
    };

    const { error } = existing
      ? await supabase.from("watched").update(payload).eq("id", existing.id)
      : await supabase.from("watched").insert(payload);

    if (error) {
      setFavouriteError(error.message);
      return;
    }

    setShowAddModal(false);
    setSelectedTitle(null);
    setAddRating(0);
    setSearchQ("");
    await loadWatchlists();
  }

  async function createCollection(
    name: string,
    isPrivate: boolean,
    titles: { tmdb_id: number; media_type: string; title: string; poster_path: string | null }[]
  ) {
    if (!userId || !name.trim()) return "Give the collection a name.";
    if (titles.length === 0) return "Add at least 1 movie or TV show before creating the collection.";

    const uniqueTitles = titles.filter(
      (item, index, list) =>
        list.findIndex((row) => row.tmdb_id === item.tmdb_id && row.media_type === item.media_type) === index
    );

    const payload = {
      user_id: userId,
      name: name.trim(),
      slug: slugifyCollectionName(name),
      is_default: false,
      can_delete: true,
      is_private: isPrivate,
    };
    let { data, error } = await supabase
      .from("collections")
      .insert(payload)
      .select("id, name, slug, can_delete, is_default, is_private")
      .single();
    if (error) {
      const { is_private: _ignored, ...withoutPrivate } = payload;
      const fallback = await supabase
        .from("collections")
        .insert(withoutPrivate)
        .select("id, name, slug, can_delete, is_default")
        .single();
      data = fallback.data;
      error = fallback.error;
      if (!error && isPrivate) {
        return "Private collections need supabase-updates-8.sql run in Supabase.";
      }
    }
    if (error || !data) return error?.message || "Could not create that collection.";

    const { error: itemsError } = await supabase.from("collection_items").insert(
      uniqueTitles.map((item) => ({
        collection_id: data.id,
        user_id: userId,
        tmdb_id: item.tmdb_id,
        media_type: item.media_type,
        title: item.title,
        poster_path: item.poster_path,
      }))
    );
    if (itemsError) {
      await supabase.from("collections").delete().eq("id", data.id).eq("user_id", userId);
      return itemsError.message.toLowerCase().includes("duplicate") ? "Already added" : itemsError.message;
    }

    setShowNewCollection(false);
    await loadWatchlists();
    return null;
  }

  const likesCollection = collections.find((c) => c.slug === LIKES_COLLECTION_SLUG);
  const customCollections = collections.filter((c) => c.slug !== LIKES_COLLECTION_SLUG);

  if (loading) {
    return <div className="max-w-5xl mx-auto px-4 py-20 text-center text-[var(--text-muted)]">Loading watchlists...</div>;
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">My Watchlists</h1>
        <p className="text-sm text-[var(--text-secondary)]">Your favourites, likes, collections, and recent watches.</p>
      </div>

      <section className="mb-10">
        <button
          onClick={() => setShowNewCollection(true)}
          className="btn-gold w-full py-4 text-base"
        >
          Create New Collection
        </button>
      </section>

      {favouriteError && <p className="text-red-400 text-sm mb-3">{favouriteError}</p>}
      <CollectionPosterSection
        title={
          <>
            Favourite Watches
            {profile?.favourite_watches_private && (
              <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-[var(--gold-glow)] text-gold font-normal">
                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                Private
              </span>
            )}
          </>
        }
        items={favouriteWatches}
        emptyMessage="No favourites yet."
        headerAction={
          <button
            type="button"
            onClick={() => setEditingFavouriteWatches(true)}
            className="text-xs text-gold hover:underline"
          >
            Edit collection
          </button>
        }
        footer={
          favouriteWatches.length < 3 ? (
            <button
              type="button"
              onClick={() => {
                setAddType("favourite");
                setShowAddModal(true);
                setFavouriteError("");
              }}
              className="w-full cinema-card border-dashed border-2 border-[var(--border)] hover:border-[var(--gold)] py-4 flex items-center justify-center gap-2 text-[var(--text-muted)] hover:text-gold transition-colors"
            >
              <span className="text-xl">+</span>
              <span className="text-sm">Add favourite watch</span>
            </button>
          ) : null
        }
      />

      {likesCollection && (
        <CollectionPosterSection
          title="Likes"
          items={collectionItems[likesCollection.id] || []}
          emptyMessage="Nothing liked yet. Use the heart on a title page."
        />
      )}

      {customCollections.map((collection) => (
        <CollectionPosterSection
          key={collection.id}
          title={
            <>
              {collection.name}
              {collection.is_private && (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-[var(--gold-glow)] text-gold font-normal">
                  <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  Private
                </span>
              )}
            </>
          }
          items={collectionItems[collection.id] || []}
          emptyMessage="Nothing saved here yet."
          headerAction={
            collection.can_delete ? (
              <button
                type="button"
                onClick={() => setEditingCollection(collection)}
                className="text-xs text-gold hover:underline"
              >
                Edit collection
              </button>
            ) : null
          }
        />
      ))}

      <CollectionPosterSection
        title={
          <>
            Recent Watches
            {profile?.recent_watches_private && (
              <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-[var(--gold-glow)] text-gold font-normal">
                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                Private
              </span>
            )}
          </>
        }
        items={recentWatches}
        emptyMessage="No recent watches yet."
        headerAction={
          <button
            type="button"
            onClick={() => setEditingRecentWatches(true)}
            className="text-xs text-gold hover:underline"
          >
            Edit collection
          </button>
        }
        footer={
          <button
            type="button"
            onClick={() => {
              setAddType("recent");
              setShowAddModal(true);
            }}
            className="w-full cinema-card border-dashed border-2 border-[var(--border)] hover:border-[var(--gold)] py-4 flex items-center justify-center gap-2 text-[var(--text-muted)] hover:text-gold transition-colors"
          >
            <span className="text-xl">+</span>
            <span className="text-sm">Add recent watch</span>
          </button>
        }
      />

      {showAddModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="cinema-card p-6 w-full max-w-lg max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">
                Add to {addType === "favourite" ? "Favourites" : "Recent Watches"}
              </h3>
              <button onClick={() => { setShowAddModal(false); setSelectedTitle(null); }} className="text-2xl text-[var(--text-muted)] hover:text-white">×</button>
            </div>

            {!selectedTitle ? (
              <>
                <input
                  className="cinema-input mb-4"
                  placeholder="Search movies or TV shows..."
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  autoFocus
                />
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {searchResults.map((item) => (
                    <button
                      key={`${item.media_type}-${item.id}`}
                      onClick={() => setSelectedTitle(item)}
                      className="w-full flex items-center gap-3 p-2 rounded hover:bg-[var(--bg-elevated)] text-left"
                    >
                      <div className="w-10 h-14 bg-[var(--bg-elevated)] rounded overflow-hidden flex-shrink-0">
                        {item.poster_path && (
                          <img src={posterUrl(item.poster_path, "w185") || ""} alt="" className="w-full h-full object-cover" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-medium">{item.title || item.name}</p>
                        <p className="text-xs text-[var(--text-muted)]">{item.media_type}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div>
                <div className="flex gap-4 mb-4">
                  <div className="w-20 h-28 bg-[var(--bg-elevated)] rounded overflow-hidden flex-shrink-0">
                    {selectedTitle.poster_path && (
                      <img src={posterUrl(selectedTitle.poster_path, "w185") || ""} alt="" className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div>
                    <h4 className="font-semibold">{selectedTitle.title || selectedTitle.name}</h4>
                    <p className="text-sm text-[var(--text-muted)] capitalize">{selectedTitle.media_type}</p>
                  </div>
                </div>

                <p className="text-sm text-[var(--text-secondary)] mb-2">Drag across the stars to rate</p>
                <StarRating value={addRating} onChange={setAddRating} />
                {favouriteError && <p className="text-red-400 text-sm mt-3">{favouriteError}</p>}

                <div className="flex gap-3 mt-6">
                  <button onClick={() => void addWatch()} className="btn-gold flex-1">
                    Add to {addType === "favourite" ? "Favourites" : "Recent"}
                  </button>
                  <button onClick={() => setSelectedTitle(null)} className="btn-outline-gold">
                    Back
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {showNewCollection && (
        <NewCollectionModal
          onClose={() => setShowNewCollection(false)}
          onCreate={createCollection}
        />
      )}

      {editingCollection && userId && (
        <EditCollectionModal
          collection={editingCollection}
          items={collectionItems[editingCollection.id] || []}
          userId={userId}
          onClose={() => setEditingCollection(null)}
          onChanged={() => {
            void loadWatchlists();
          }}
        />
      )}

      {editingRecentWatches && userId && profile && (
        <EditRecentWatchesModal
          items={recentWatches}
          userId={userId}
          isPrivate={!!profile.recent_watches_private}
          kind="recent"
          onClose={() => setEditingRecentWatches(false)}
          onChanged={() => {
            void loadWatchlists();
          }}
        />
      )}

      {editingFavouriteWatches && userId && profile && (
        <EditRecentWatchesModal
          items={favouriteWatches}
          userId={userId}
          isPrivate={!!profile.favourite_watches_private}
          kind="favourite"
          onClose={() => setEditingFavouriteWatches(false)}
          onChanged={() => {
            void loadWatchlists();
          }}
        />
      )}
    </div>
  );
}