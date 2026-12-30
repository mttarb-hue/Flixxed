"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { posterUrl } from "@/lib/tmdb";
import Avatar from "@/components/Avatar";
import { usePresence } from "@/components/PresenceProvider";
import { presenceProfileCaption, presenceTextClass } from "@/lib/presence";
import { emitProfileUpdated, displayName, profileHref } from "@/lib/profile";
import { updateOwnProfile } from "@/lib/profileUpdate";
import { ensureDefaultCollections, LIKES_COLLECTION_SLUG, slugifyCollectionName } from "@/lib/collections";
import StarRating from "@/components/StarRating";
import ConfirmDialog from "@/components/ConfirmDialog";
import EditCollectionModal from "@/components/EditCollectionModal";
import EditRecentWatchesModal from "@/components/EditRecentWatchesModal";
import NewCollectionModal from "@/components/NewCollectionModal";
import CollectionPosterSection from "@/components/CollectionPosterSection";
import { formatPostedAt } from "@/lib/formatPostedAt";
import FollowButton from "@/components/FollowButton";
import AvatarCropModal from "@/components/AvatarCropModal";
import { getFollowRelation, type FollowRelation } from "@/lib/follows";

interface Profile {
  id: string;
  username: string | null;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  is_private?: boolean | null;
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

export default function ProfileClient() {
  const params = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isOwnProfile, setIsOwnProfile] = useState(false);
  const otherProfilePresence = usePresence(!isOwnProfile && profile ? profile.id : null);
  const [canViewContent, setCanViewContent] = useState(true);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editPrivate, setEditPrivate] = useState(false);
  const [usernameError, setUsernameError] = useState("");
  const [profileSaveError, setProfileSaveError] = useState("");
  const [avatarError, setAvatarError] = useState("");
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);

  const [recentWatches, setRecentWatches] = useState<any[]>([]);
  const [favouriteWatches, setFavouriteWatches] = useState<any[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [collectionItems, setCollectionItems] = useState<Record<string, any[]>>({});
  const [favouriteError, setFavouriteError] = useState("");

  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followsYou, setFollowsYou] = useState(false);
  const [iBlockedThem, setIBlockedThem] = useState(false);
  const [theyBlockedMe, setTheyBlockedMe] = useState(false);
  const [blockLimitedView, setBlockLimitedView] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [confirmUnblock, setConfirmUnblock] = useState(false);
  const [blockActionError, setBlockActionError] = useState("");
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const [peopleModal, setPeopleModal] = useState<"followers" | "following" | null>(null);
  const [showLoggedModal, setShowLoggedModal] = useState(false);
  const [peopleList, setPeopleList] = useState<any[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [followerIds, setFollowerIds] = useState<Set<string>>(new Set());
  const [pendingRequestIds, setPendingRequestIds] = useState<Set<string>>(new Set());
  const [confirmSave, setConfirmSave] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [addType, setAddType] = useState<"favourite" | "recent">("favourite");
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedTitle, setSelectedTitle] = useState<any>(null);
  const [addRating, setAddRating] = useState(0);

  const [showNewCollection, setShowNewCollection] = useState(false);
  const [editingCollection, setEditingCollection] = useState<Collection | null>(null);
  const [editingRecentWatches, setEditingRecentWatches] = useState(false);
  const [editingFavouriteWatches, setEditingFavouriteWatches] = useState(false);

  useEffect(() => {
    setEditing(false);
    loadProfile();
  }, [params.id, pathname]);

  useEffect(() => {
    const leaveEdit = () => setEditing(false);
    window.addEventListener("flixxed:leave-profile-edit", leaveEdit);
    return () => window.removeEventListener("flixxed:leave-profile-edit", leaveEdit);
  }, []);

  useEffect(() => {
    if (!profileMenuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [profileMenuOpen]);

  async function fetchFollowCounts(profileId: string) {
    const { count: followers } = await supabase
      .from("follows")
      .select("*", { count: "exact", head: true })
      .eq("following_id", profileId);
    const { count: followingCountRes } = await supabase
      .from("follows")
      .select("*", { count: "exact", head: true })
      .eq("follower_id", profileId);
    setFollowersCount(followers || 0);
    setFollowingCount(followingCountRes || 0);
  }

  async function loadProfile(silent = false) {
    if (!silent) setLoading(true);
    setErrorMsg("");
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUser(user);

    const idOrUsername = params.id as string;
    let profileData: Profile | null = null;

    try {
      if (idOrUsername === "me") {
        if (!user) {
          router.push("/auth");
          return;
        }

        let { data } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

        if (!data) {
          const baseUsername = "user_" + user.id.replace(/-/g, "").slice(0, 8);
          const { data: created, error: createErr } = await supabase
            .from("profiles")
            .upsert({
              id: user.id,
              username: baseUsername,
              display_name: user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split("@")[0] || "New User",
              avatar_url: user.user_metadata?.avatar_url || null,
            })
            .select()
            .single();

          if (createErr) {
            console.error("Profile create error:", createErr);
            setErrorMsg("Could not create profile: " + createErr.message);
            setLoading(false);
            return;
          }
          data = created;
        }

        profileData = data;
        setIsOwnProfile(true);
        setIBlockedThem(false);
        setTheyBlockedMe(false);
        setBlockLimitedView(false);
        setCanViewContent(true);
      } else {
        let { data } = await supabase
          .from("profiles")
          .select("*")
          .eq("username", idOrUsername)
          .maybeSingle();

        if (!data) {
          const res = await supabase
            .from("profiles")
            .select("*")
            .eq("id", idOrUsername)
            .maybeSingle();
          data = res.data;
        }
        profileData = data;
        const own = user?.id === data?.id;
        setIsOwnProfile(own);

      }

      if (!profileData) {
        setErrorMsg("Profile not found");
        setLoading(false);
        return;
      }

      setProfile(profileData);
      setEditName(profileData.display_name || "");
      setEditUsername(profileData.username || "");
      setEditBio(profileData.bio || "");
      setEditPrivate(!!profileData.is_private);

      const own = user?.id === profileData.id;
      let following = own;
      let blockedByMe = false;
      let blockedMe = false;

      if (user && !own) {
        const { data: follow } = await supabase
          .from("follows")
          .select("*")
          .eq("follower_id", user.id)
          .eq("following_id", profileData.id)
          .maybeSingle();
        following = !!follow;
        setIsFollowing(following);
        const { data: back } = await supabase
          .from("follows")
          .select("follower_id")
          .eq("follower_id", profileData.id)
          .eq("following_id", user.id)
          .maybeSingle();
        setFollowsYou(!!back);

        const { data: pending } = await supabase
          .from("follow_requests")
          .select("target_id")
          .eq("requester_id", user.id)
          .eq("target_id", profileData.id)
          .maybeSingle();
        setPendingRequestIds(pending ? new Set([profileData.id]) : new Set());

        const { data: outBlock } = await supabase
          .from("blocks")
          .select("blocker_id")
          .eq("blocker_id", user.id)
          .eq("blocked_id", profileData.id)
          .maybeSingle();
        const { data: inBlock } = await supabase
          .from("blocks")
          .select("blocker_id")
          .eq("blocker_id", profileData.id)
          .eq("blocked_id", user.id)
          .maybeSingle();
        blockedByMe = !!outBlock;
        blockedMe = !!inBlock;
      } else if (own) {
        setIBlockedThem(false);
        setTheyBlockedMe(false);
        setBlockLimitedView(false);
      }

      setIBlockedThem(blockedByMe);
      setTheyBlockedMe(blockedMe);

      const limited = !own && blockedMe && !blockedByMe;
      const viewable = own || blockedByMe || (!limited && (!profileData.is_private || following));
      setBlockLimitedView(limited);
      setCanViewContent(viewable);

      if (viewable) {
        const watches: any[] = [];
        const watchPageSize = 1000;
        for (let from = 0; ; from += watchPageSize) {
          const { data: page } = await supabase
            .from("watched")
            .select("*")
            .eq("user_id", profileData.id)
            .order("created_at", { ascending: false })
            .order("id", { ascending: true })
            .range(from, from + watchPageSize - 1);
          watches.push(...(page || []));
          if (!page || page.length < watchPageSize) break;
        }

        setRecentWatches(watches.filter((w: any) => !w.is_favourite));
        setFavouriteWatches(watches.filter((w: any) => w.is_favourite));

        if (own) await ensureDefaultCollections(supabase, profileData.id);

        let { data: cols, error: colsError } = await supabase
          .from("collections")
          .select("id, name, slug, can_delete, is_default, is_private")
          .eq("user_id", profileData.id)
          .order("created_at", { ascending: true });
        if (colsError) {
          const fallback = await supabase
            .from("collections")
            .select("id, name, slug, can_delete, is_default")
            .eq("user_id", profileData.id)
            .order("created_at", { ascending: true });
          cols = fallback.data;
        }
        setCollections(cols || []);

        if (cols && cols.length > 0) {
          const items: any[] = [];
          const pageSize = 1000;
          for (let from = 0; ; from += pageSize) {
            const { data: page } = await supabase
              .from("collection_items")
              .select("*")
              .eq("user_id", profileData.id)
              .order("created_at", { ascending: false })
              .order("id", { ascending: true })
              .range(from, from + pageSize - 1);
            items.push(...(page || []));
            if (!page || page.length < pageSize) break;
          }
          const grouped: Record<string, any[]> = {};
          items.forEach((item: any) => {
            grouped[item.collection_id] = grouped[item.collection_id] || [];
            grouped[item.collection_id].push(item);
          });
          setCollectionItems(grouped);
        } else {
          setCollectionItems({});
        }

        await fetchFollowCounts(profileData.id);
      } else if (limited) {
        setRecentWatches([]);
        setFavouriteWatches([]);
        setCollections([]);
        setCollectionItems({});
        await fetchFollowCounts(profileData.id);
      } else {
        setRecentWatches([]);
        setFavouriteWatches([]);
        setCollections([]);
        setCollectionItems({});
        setFollowersCount(0);
        setFollowingCount(0);
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Failed to load profile");
    }

    setLoading(false);
  }

  async function saveProfile() {
    if (!profile || !currentUser) return;
    setUsernameError("");
    setProfileSaveError("");

    const { data: updated, error } = await updateOwnProfile(supabase, currentUser.id, {
      display_name: editName,
      username: editUsername,
      bio: editBio,
      is_private: editPrivate,
    });

    if (error) {
      if (error.toLowerCase().includes("username")) {
        setUsernameError(error);
      } else {
        setProfileSaveError(error);
      }
      return;
    }

    if (!updated) return;

    setProfile((prev) => (prev ? { ...prev, ...updated } : updated));
    setEditName(updated.display_name || "");
    setEditUsername(updated.username || "");
    setEditBio(updated.bio || "");
    setEditPrivate(!!updated.is_private);
    setEditing(false);
    emitProfileUpdated();

    if (isOwnProfile && updated.username && params.id === "me") {
      router.replace(`/profile/${updated.username}`);
    } else {
      void loadProfile(true);
    }
  }

  async function uploadAvatar(file: Blob) {
    setAvatarError("");

    if (!currentUser) {
      setAvatarError("You must be signed in to upload a profile picture.");
      return;
    }

    const path = `${currentUser.id}/avatar.jpg`;
    setAvatarUploading(true);

    try {
      const { error: uploadError } = await supabase.storage
        .from("Avatars")
        .upload(path, file, { upsert: true, contentType: "image/jpeg" });

      if (uploadError) {
        console.error("Avatar upload error:", uploadError);
        setAvatarError(uploadError.message);
        return;
      }

      const { data } = supabase.storage.from("Avatars").getPublicUrl(path);
      const publicUrl = `${data.publicUrl}?v=${Date.now()}`;
      const { data: updatedProfile, error: profileUpdateError } = await supabase
        .from("profiles")
        .update({ avatar_url: publicUrl })
        .eq("id", currentUser.id)
        .select("id")
        .maybeSingle();

      if (profileUpdateError) {
        console.error("Avatar profile update error:", profileUpdateError);
        setAvatarError(profileUpdateError.message);
        return;
      }
      if (!updatedProfile) {
        setAvatarError("The picture uploaded, but your profile could not be updated.");
        return;
      }

      setProfile((currentProfile) =>
        currentProfile ? { ...currentProfile, avatar_url: publicUrl } : currentProfile
      );
      emitProfileUpdated();
    } catch (error) {
      console.error("Avatar upload error:", error);
      setAvatarError(error instanceof Error ? error.message : "Could not upload profile picture.");
    } finally {
      setAvatarUploading(false);
    }
  }

  async function blockUser() {
    if (!currentUser || !profile || isOwnProfile) return;
    setBlockActionError("");
    const { error } = await supabase.from("blocks").insert({
      blocker_id: currentUser.id,
      blocked_id: profile.id,
    });
    if (error) {
      setBlockActionError(
        error.message.includes("blocks")
          ? "Blocking needs supabase-updates-18.sql run in Supabase."
          : error.message
      );
      return;
    }
    await supabase
      .from("follows")
      .delete()
      .eq("follower_id", currentUser.id)
      .eq("following_id", profile.id);
    await supabase
      .from("follows")
      .delete()
      .eq("follower_id", profile.id)
      .eq("following_id", currentUser.id);
    await supabase
      .from("follow_requests")
      .delete()
      .eq("requester_id", currentUser.id)
      .eq("target_id", profile.id);
    await supabase
      .from("follow_requests")
      .delete()
      .eq("requester_id", profile.id)
      .eq("target_id", currentUser.id);
    setConfirmBlock(false);
    await loadProfile(true);
  }

  async function unblockUser() {
    if (!currentUser || !profile || isOwnProfile) return;
    setBlockActionError("");
    const { error } = await supabase
      .from("blocks")
      .delete()
      .eq("blocker_id", currentUser.id)
      .eq("blocked_id", profile.id);
    if (error) {
      setBlockActionError(error.message);
      return;
    }
    setConfirmUnblock(false);
    await loadProfile(true);
  }

  function applyRelation(next: FollowRelation) {
    if (next === "requested") {
      setPendingRequestIds(new Set(profile ? [profile.id] : []));
      return;
    }
    setPendingRequestIds(new Set());
    const wasFollowing = isFollowing;
    const nowFollowing = next === "following" || next === "friends";
    setIsFollowing(nowFollowing);
    if (wasFollowing && !nowFollowing) {
      setFollowersCount((c) => Math.max(0, c - 1));
      if (profile?.is_private) setCanViewContent(false);
    }
    if (!wasFollowing && nowFollowing) {
      setFollowersCount((c) => c + 1);
      loadProfile();
    }
  }

  async function openPeople(kind: "followers" | "following") {
    if (!profile || !canViewContent) return;
    setPeopleModal(kind);
    if (currentUser) {
      const { data: mineFollowing } = await supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", currentUser.id);
      const { data: mineFollowers } = await supabase
        .from("follows")
        .select("follower_id")
        .eq("following_id", currentUser.id);
      setFollowingIds(new Set((mineFollowing || []).map((row: any) => row.following_id)));
      setFollowerIds(new Set((mineFollowers || []).map((row: any) => row.follower_id)));
      const { data: pendingRows } = await supabase
        .from("follow_requests")
        .select("target_id")
        .eq("requester_id", currentUser.id);
      setPendingRequestIds(new Set((pendingRows || []).map((row: { target_id: string }) => row.target_id)));
    }
    const { data: followRows } = kind === "followers"
      ? await supabase.from("follows").select("follower_id").eq("following_id", profile.id)
      : await supabase.from("follows").select("following_id").eq("follower_id", profile.id);

    const ids = (followRows || []).map((row: any) => kind === "followers" ? row.follower_id : row.following_id);
    if (ids.length === 0) {
      setPeopleList([]);
      return;
    }

    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url, is_private")
      .in("id", ids);
    setPeopleList(profiles || []);
  }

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

  async function addWatch() {
    if (!selectedTitle || !currentUser || !profile) return;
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
      .eq("user_id", profile.id)
      .eq("tmdb_id", selectedTitle.id)
      .eq("media_type", selectedTitle.media_type)
      .maybeSingle();

    const payload = {
      user_id: profile.id,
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
    loadProfile();
  }

  async function createCollection(
    name: string,
    isPrivate: boolean,
    titles: { tmdb_id: number; media_type: string; title: string; poster_path: string | null }[]
  ) {
    if (!currentUser || !name.trim()) return "Give the collection a name.";
    if (titles.length === 0) return "Add at least 1 movie or TV show before creating the collection.";
    const payload = {
      user_id: currentUser.id,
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
      titles.map((item) => ({
        collection_id: data.id,
        user_id: currentUser.id,
        tmdb_id: item.tmdb_id,
        media_type: item.media_type,
        title: item.title,
        poster_path: item.poster_path,
      }))
    );
    if (itemsError) {
      await supabase.from("collections").delete().eq("id", data.id).eq("user_id", currentUser.id);
      return itemsError.message;
    }

    setShowNewCollection(false);
    await loadProfile(true);
    return null;
  }

  if (loading) {
    return <div className="max-w-5xl mx-auto px-4 py-20 text-center text-[var(--text-muted)]">Loading profile...</div>;
  }

  if (!profile) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold mb-2">Profile not found</h1>
        {errorMsg && <p className="text-red-400 text-sm mb-4">{errorMsg}</p>}
        <p className="text-[var(--text-muted)] text-sm mb-4">
          If this is your account, make sure you ran the SQL schema in Supabase.
        </p>
        <Link href="/search" className="text-gold hover:underline">Search for people</Link>
      </div>
    );
  }

  const likesCollection = collections.find((c) => c.slug === LIKES_COLLECTION_SLUG);
  const customCollections = collections.filter((c) => c.slug !== LIKES_COLLECTION_SLUG);

  const loggedGroups = [
    ...(isOwnProfile || !profile.favourite_watches_private
      ? [{ id: "favourites", name: "Favourite Watches", items: favouriteWatches }]
      : []),
    ...(likesCollection
      ? [
          {
            id: likesCollection.id,
            name: "Likes",
            items: collectionItems[likesCollection.id] || [],
          },
        ]
      : []),
    ...customCollections.map((collection) => ({
      id: collection.id,
      name: collection.name,
      items: collectionItems[collection.id] || [],
    })),
    ...(isOwnProfile || !profile.recent_watches_private
      ? [{ id: "recent", name: "Recent Watches", items: recentWatches }]
      : []),
  ];
  const loggedCount = loggedGroups.reduce((total, group) => total + group.items.length, 0);
  const canViewLogged =
    isOwnProfile ||
    (canViewContent && !iBlockedThem && !theyBlockedMe && (!profile.is_private || isFollowing));

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="cinema-card p-6 sm:p-8 mb-8 relative">
        {!isOwnProfile && !blockLimitedView && !iBlockedThem && !editing && (
          <div className="absolute top-4 right-4 z-20" ref={profileMenuRef}>
            <button
              type="button"
              aria-label="Profile options"
              aria-expanded={profileMenuOpen}
              onClick={() => setProfileMenuOpen((open) => !open)}
              className="p-2 rounded-lg text-white hover:bg-white/10 transition-colors"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <circle cx="12" cy="5" r="1.75" />
                <circle cx="12" cy="12" r="1.75" />
                <circle cx="12" cy="19" r="1.75" />
              </svg>
            </button>
            {profileMenuOpen && (
              <div className="absolute right-0 mt-1 min-w-[9rem] rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] shadow-lg py-1">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setConfirmBlock(true);
                  }}
                  className="hover-action-text block w-full text-left px-4 py-2.5 text-sm text-white"
                >
                  Block
                </button>
              </div>
            )}
          </div>
        )}
        <div className="flex flex-col sm:flex-row gap-6 items-start">
          <div className="flex flex-col items-center gap-2">
            {editing ? (
              <label className="cursor-pointer relative">
                <Avatar
                  url={profile.avatar_url}
                  name={displayName(profile)}
                  size={96}
                  className="border-2"
                  presenceUserId={!isOwnProfile ? profile.id : null}
                />
                <span className="absolute inset-x-0 bottom-0 rounded-b-full bg-black/60 text-[10px] text-center py-1">
                  {avatarUploading ? "Uploading..." : "Change photo"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={avatarUploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    if (file.type && !file.type.startsWith("image/")) {
                      setAvatarError("Choose an image file.");
                      return;
                    }
                    setCropFile(file);
                  }}
                />
              </label>
            ) : (
              <Avatar
                url={blockLimitedView ? null : profile.avatar_url}
                name={displayName(profile)}
                size={96}
                className={blockLimitedView ? "border-2 opacity-70 grayscale" : "border-2"}
                presenceUserId={!isOwnProfile && !blockLimitedView ? profile.id : null}
                showPresence={!blockLimitedView}
              />
            )}
            {!isOwnProfile && !blockLimitedView && (
              <p className={`text-[10px] sm:text-xs text-center font-medium ${presenceTextClass(otherProfilePresence)}`}>
                {presenceProfileCaption(otherProfilePresence)}
              </p>
            )}
            {avatarError && <p className="text-red-400 text-sm">{avatarError}</p>}
          </div>

          <div className="flex-1 w-full">
            {editing ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-[var(--text-secondary)] mb-1">Display name</label>
                  <input className="cinema-input" value={editName} onChange={(e) => setEditName(e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm text-[var(--text-secondary)] mb-1">Username</label>
                  <div className="flex items-center gap-2">
                    <span className="text-[var(--text-muted)]">@</span>
                    <input
                      className="cinema-input"
                      value={editUsername}
                      onChange={(e) => setEditUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, "").toLowerCase())}
                    />
                  </div>
                  {usernameError && <p className="text-red-400 text-sm mt-1">{usernameError}</p>}
                </div>
                {profileSaveError && <p className="text-red-400 text-sm">{profileSaveError}</p>}
                <div>
                  <label className="block text-sm text-[var(--text-secondary)] mb-1">Bio</label>
                  <textarea className="cinema-input min-h-[80px]" value={editBio} onChange={(e) => setEditBio(e.target.value)} />
                </div>
                <label className="flex items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={editPrivate}
                    onChange={(e) => setEditPrivate(e.target.checked)}
                  />
                  Private account — only followers can see your lists, followers, and following
                </label>
                <div className="flex gap-3">
                  <button onClick={() => setConfirmSave(true)} className="btn-gold text-sm">Save</button>
                  <button onClick={() => setEditing(false)} className="btn-outline-gold text-sm">Cancel</button>
                </div>
              </div>
            ) : (
              <>
                {blockLimitedView ? (
                  <>
                    <h1 className="text-2xl font-bold text-[var(--text-muted)] mb-3">User</h1>
                    <div className="flex flex-wrap gap-6 text-sm mb-4">
                      <p>
                        <span className="font-semibold text-gold">{followersCount}</span>{" "}
                        <span className="text-[var(--text-muted)]">Followers</span>
                      </p>
                      <p>
                        <span className="font-semibold text-gold">{followingCount}</span>{" "}
                        <span className="text-[var(--text-muted)]">Following</span>
                      </p>
                      <p>
                        <span className="font-semibold text-[var(--text-muted)]">Private</span>{" "}
                        <span className="text-[var(--text-muted)]">Logged</span>
                      </p>
                    </div>
                    <p className="text-sm text-[var(--text-secondary)]">
                      You can&apos;t view this person&apos;s lists or activity.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2 mb-1">
                      <h1 className="text-2xl font-bold">{profile.display_name || "User"}</h1>
                      {profile.is_private && (
                        <span className="text-xs px-2 py-0.5 rounded bg-[var(--gold-glow)] text-gold">Private</span>
                      )}
                    </div>
                    {profile.username && <p className="text-[var(--text-muted)] mb-3">@{profile.username}</p>}
                    {canViewContent && profile.bio && (
                      <p className="text-sm mb-4 max-w-lg whitespace-pre-wrap">{profile.bio}</p>
                    )}

                    {canViewContent ? (
                      <div className="flex flex-wrap gap-4 text-sm mb-4">
                        <button type="button" onClick={() => openPeople("followers")} className="hover:text-gold">
                          <span className="font-semibold text-gold">{followersCount}</span>{" "}
                          <span className="text-[var(--text-muted)]">Followers</span>
                        </button>
                        <button type="button" onClick={() => openPeople("following")} className="hover:text-gold">
                          <span className="font-semibold text-gold">{followingCount}</span>{" "}
                          <span className="text-[var(--text-muted)]">Following</span>
                        </button>
                        {canViewLogged ? (
                          <button
                            type="button"
                            onClick={() => setShowLoggedModal(true)}
                            className="hover:text-gold"
                          >
                            <span className="font-semibold text-gold">{loggedCount}</span>{" "}
                            <span className="text-[var(--text-muted)]">Logged</span>
                          </button>
                        ) : (
                          <p>
                            <span className="font-semibold text-[var(--text-muted)]">Private</span>{" "}
                            <span className="text-[var(--text-muted)]">Logged</span>
                          </p>
                        )}
                      </div>
                    ) : (
                      <>
                        <p className="text-sm text-[var(--text-secondary)] mb-4">
                          This account is private. Request to follow them to see their watches, followers, and lists.
                        </p>
                        <div className="flex flex-wrap gap-6 text-sm mb-4">
                          <p>
                            <span className="font-semibold text-[var(--text-muted)]">Private</span>{" "}
                            <span className="text-[var(--text-muted)]">Logged</span>
                          </p>
                        </div>
                      </>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      {isOwnProfile ? (
                        <button
                          type="button"
                          onClick={() => {
                            setProfileSaveError("");
                            setUsernameError("");
                            setEditing(true);
                          }}
                          className="btn-outline-gold text-sm"
                        >
                          Edit Profile
                        </button>
                      ) : iBlockedThem ? (
                        <button
                          type="button"
                          onClick={() => setConfirmUnblock(true)}
                          className="hover-action-text text-sm font-semibold text-red-400"
                        >
                          Blocked
                        </button>
                      ) : (
                        <>
                          <FollowButton
                            currentUserId={currentUser?.id}
                            targetId={profile.id}
                            size="md"
                            targetIsPrivate={!!profile.is_private}
                            relation={getFollowRelation(
                              currentUser?.id,
                              profile.id,
                              new Set(isFollowing ? [profile.id] : []),
                              new Set(followsYou ? [profile.id] : []),
                              pendingRequestIds
                            )}
                            onChanged={applyRelation}
                          />
                          <Link
                            href={`/messages?to=${profile.id}`}
                            className="btn-outline-gold text-sm min-w-[7.75rem] text-center"
                          >
                            Message
                          </Link>
                        </>
                      )}
                    </div>
                    {blockActionError && <p className="text-red-400 text-sm mt-2">{blockActionError}</p>}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {canViewContent && (
        <>
          {favouriteError && <p className="text-red-400 text-sm mb-3">{favouriteError}</p>}
          {!isOwnProfile && profile.favourite_watches_private ? (
            <section className="mb-10">
              <h2 className="text-xl font-semibold flex items-center gap-2 mb-4">
                <span className="w-1 h-5 bg-[var(--gold)] rounded-full" />
                Favourite Watches
              </h2>
              <p className="text-[var(--text-muted)] text-sm">This collection is private.</p>
            </section>
          ) : (
            <CollectionPosterSection
              showLoggedDate
              title={
                <>
                  Favourite Watches
                  {profile.favourite_watches_private && (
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
                isOwnProfile ? (
                  <button
                    type="button"
                    onClick={() => setEditingFavouriteWatches(true)}
                    className="text-xs text-gold hover:underline"
                  >
                    Edit collection
                  </button>
                ) : undefined
              }
              footer={
                isOwnProfile && favouriteWatches.length < 3 ? (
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
          )}

          {likesCollection && (
            <CollectionPosterSection
              showLoggedDate
              title="Likes"
              items={collectionItems[likesCollection.id] || []}
              emptyMessage="Nothing liked yet."
            />
          )}

          {customCollections.map((collection) => (
            <CollectionPosterSection
              key={collection.id}
              showLoggedDate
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
                isOwnProfile && collection.can_delete ? (
                  <button
                    type="button"
                    onClick={() => setEditingCollection(collection)}
                    className="text-xs text-gold hover:underline"
                  >
                    Edit collection
                  </button>
                ) : undefined
              }
            />
          ))}

          {!isOwnProfile && profile.recent_watches_private ? (
            <section className="mb-10">
              <h2 className="text-xl font-semibold flex items-center gap-2 mb-4">
                <span className="w-1 h-5 bg-[var(--gold)] rounded-full" />
                Recent Watches
              </h2>
              <p className="text-[var(--text-muted)] text-sm">This collection is private.</p>
            </section>
          ) : (
            <CollectionPosterSection
              className="mb-0"
              showLoggedDate
              title={
                <>
                  Recent Watches
                  {profile.recent_watches_private && (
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
                isOwnProfile ? (
                  <button
                    type="button"
                    onClick={() => setEditingRecentWatches(true)}
                    className="text-xs text-gold hover:underline"
                  >
                    Edit collection
                  </button>
                ) : undefined
              }
              footer={
                isOwnProfile ? (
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
                ) : null
              }
            />
          )}

          {isOwnProfile && (
            <section className="mt-10">
              <button
                onClick={() => setShowNewCollection(true)}
                className="btn-gold w-full py-4 text-base"
              >
                Create New Collection
              </button>
            </section>
          )}
        </>
      )}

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
                  <button onClick={addWatch} className="btn-gold flex-1">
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

      {cropFile && (
        <AvatarCropModal
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onConfirm={(blob) => {
            setCropFile(null);
            void uploadAvatar(blob);
          }}
        />
      )}

      {showNewCollection && (
        <NewCollectionModal
          onClose={() => setShowNewCollection(false)}
          onCreate={createCollection}
        />
      )}

      {editingCollection && currentUser && (
        <EditCollectionModal
          collection={editingCollection}
          items={collectionItems[editingCollection.id] || []}
          userId={currentUser.id}
          onClose={() => setEditingCollection(null)}
          onChanged={() => {
            void loadProfile(true);
          }}
        />
      )}

      {editingRecentWatches && currentUser && profile && (
        <EditRecentWatchesModal
          items={recentWatches}
          userId={currentUser.id}
          isPrivate={!!profile.recent_watches_private}
          kind="recent"
          onClose={() => setEditingRecentWatches(false)}
          onChanged={() => {
            void loadProfile(true);
          }}
        />
      )}

      {editingFavouriteWatches && currentUser && profile && (
        <EditRecentWatchesModal
          items={favouriteWatches}
          userId={currentUser.id}
          isPrivate={!!profile.favourite_watches_private}
          kind="favourite"
          onClose={() => setEditingFavouriteWatches(false)}
          onChanged={() => {
            void loadProfile(true);
          }}
        />
      )}

      {confirmSave && (
        <ConfirmDialog
          title="Are you sure you want to save these changes?"
          confirmLabel="Save"
          onCancel={() => setConfirmSave(false)}
          onConfirm={() => {
            setConfirmSave(false);
            void saveProfile();
          }}
        />
      )}

      {confirmBlock && profile && (
        <ConfirmDialog
          title={`Are you sure you want to block ${displayName(profile)}?`}
          confirmLabel="Block"
          onCancel={() => setConfirmBlock(false)}
          onConfirm={() => void blockUser()}
        />
      )}

      {confirmUnblock && profile && (
        <ConfirmDialog
          title={`Are you sure you want to unblock ${displayName(profile)}?`}
          confirmLabel="Unblock"
          onCancel={() => setConfirmUnblock(false)}
          onConfirm={() => void unblockUser()}
        />
      )}

      {peopleModal && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          onClick={() => setPeopleModal(null)}
        >
          <div
            className="cinema-card p-6 w-full max-w-md max-h-[70vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold capitalize">{peopleModal}</h3>
              <button onClick={() => setPeopleModal(null)} className="text-2xl text-[var(--text-muted)] hover:text-white">×</button>
            </div>
            <div className="space-y-3">
              {peopleList.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">No one here yet.</p>
              ) : (
                peopleList.map((person) => (
                  <div key={person.id} className="flex items-center justify-between gap-3 p-2 rounded hover:bg-[var(--bg-elevated)]">
                    <Link
                      href={profileHref(person)}
                      onClick={() => setPeopleModal(null)}
                      className="flex items-center gap-3 min-w-0"
                    >
                      <Avatar url={person.avatar_url} name={displayName(person)} size={40} presenceUserId={person.id} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{displayName(person)}</p>
                        {person.username && <p className="text-xs text-[var(--text-muted)]">@{person.username}</p>}
                      </div>
                    </Link>
                    <FollowButton
                      currentUserId={currentUser?.id}
                      targetId={person.id}
                      targetIsPrivate={!!person.is_private}
                      relation={getFollowRelation(
                        currentUser?.id,
                        person.id,
                        followingIds,
                        followerIds,
                        pendingRequestIds
                      )}
                      onChanged={(next) => {
                        if (next === "requested") {
                          setPendingRequestIds((current) => new Set(current).add(person.id));
                          return;
                        }
                        setPendingRequestIds((current) => {
                          const updated = new Set(current);
                          updated.delete(person.id);
                          return updated;
                        });
                        setFollowingIds((current) => {
                          const updated = new Set(current);
                          if (next === "following" || next === "friends") updated.add(person.id);
                          else updated.delete(person.id);
                          return updated;
                        });
                      }}
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {showLoggedModal && canViewLogged && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          onClick={() => setShowLoggedModal(false)}
        >
          <div
            className="cinema-card p-5 sm:p-6 w-full max-w-3xl max-h-[80vh] overflow-y-auto"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h3 className="text-xl font-semibold">Logged</h3>
                <p className="text-sm text-[var(--text-muted)]">
                  {loggedCount} {loggedCount === 1 ? "movie or show" : "movies and shows"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLoggedModal(false)}
                className="text-2xl text-[var(--text-muted)] hover:text-white"
                aria-label="Close logged items"
              >
                ×
              </button>
            </div>
            {loggedCount === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">Nothing logged in collections yet.</p>
            ) : (
              <div className="space-y-7">
                {loggedGroups.map((group) => {
                  const items = group.items;
                  if (items.length === 0) return null;
                  return (
                    <section key={group.id}>
                      <h4 className="font-semibold mb-3">
                        {group.name}{" "}
                        <span className="text-xs font-normal text-[var(--text-muted)]">({items.length})</span>
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                        {items.map((item) => {
                          const loggedStamp = formatPostedAt(item.created_at);
                          return (
                            <div key={`${group.id}-${item.id}`} className="flex flex-col min-w-0">
                              <Link
                                href={`/title/${item.media_type}/${item.tmdb_id}`}
                                onClick={() => setShowLoggedModal(false)}
                                className="cinema-card overflow-hidden hover:border-[var(--border-gold)] transition-colors"
                                title={item.title || undefined}
                              >
                                <div className="aspect-[2/3] bg-[var(--bg-elevated)]">
                                  {item.poster_path ? (
                                    <img
                                      src={posterUrl(item.poster_path, "w342") || ""}
                                      alt={item.title || ""}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)] text-center px-2">
                                      {item.title || "No poster"}
                                    </div>
                                  )}
                                </div>
                                <div className="p-2">
                                  <p className="text-xs font-medium line-clamp-2">{item.title || "Untitled"}</p>
                                  <p className="text-[10px] text-[var(--text-muted)] capitalize">{item.media_type}</p>
                                </div>
                              </Link>
                              {loggedStamp ? (
                                <p className="mt-1.5 text-[11px] leading-snug text-[var(--text-muted)]">
                                  {loggedStamp}
                                </p>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
