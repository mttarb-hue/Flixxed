"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { posterUrl } from "@/lib/tmdb";
import FlixxedLogo from "@/components/FlixxedLogo";
import AvatarCropModal from "@/components/AvatarCropModal";
import JoinCommunityModal from "@/components/JoinCommunityModal";
import BrandLoading from "@/components/BrandLoading";
import {
  type CommunityNotificationPref,
  updateCommunityMemberNotificationPref,
} from "@/lib/communityNotificationPref";

export default function CommunitiesPage() {
  const [communities, setCommunities] = useState<any[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<Blob | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [titleQuery, setTitleQuery] = useState("");
  const [titleResults, setTitleResults] = useState<any[]>([]);
  const [selectedTitle, setSelectedTitle] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [joinError, setJoinError] = useState("");
  const [joinPrefModal, setJoinPrefModal] = useState<{
    code: string;
    name: string;
    communityId?: string;
  } | null>(null);
  const [myCommunityIds, setMyCommunityIds] = useState<Set<string>>(new Set());
  const [viewMyCommunitiesOnly, setViewMyCommunitiesOnly] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const supabase = createClient();
  const router = useRouter();

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview(null);
      return;
    }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  useEffect(() => {
    void loadCommunities();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void loadCommunities();
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!titleQuery.trim() || selectedTitle) {
      setTitleResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(titleQuery)}`);
      const data = await res.json();
      setTitleResults(
        (data.results || []).filter((r: any) => r.media_type === "movie" || r.media_type === "tv").slice(0, 6)
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [titleQuery, selectedTitle]);

  async function loadCommunities() {
    setListLoading(true);
    setListError("");
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from("communities")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setListError(error.message);
      setCommunities([]);
      setListLoading(false);
      return;
    }

    let visible = data || [];
    if (user) {
      setSignedIn(true);
      const { data: memberships } = await supabase
        .from("community_members")
        .select("community_id")
        .eq("user_id", user.id)
        .eq("status", "active");
      const memberIds = new Set((memberships || []).map((m: any) => m.community_id));
      setMyCommunityIds(memberIds);
      visible = visible.filter((c) => c.is_public || memberIds.has(c.id));
    } else {
      setSignedIn(false);
      setMyCommunityIds(new Set());
      setViewMyCommunitiesOnly(false);
      visible = visible.filter((c) => c.is_public);
    }
    setCommunities(visible);
    setListLoading(false);
  }

  async function isActiveCommunityMember(communityId: string, userId: string) {
    const { data } = await supabase
      .from("community_members")
      .select("status")
      .eq("community_id", communityId)
      .eq("user_id", userId)
      .maybeSingle();
    return data?.status === "active";
  }

  async function findActiveMembershipByInviteCode(userId: string, code: string) {
    const { data: memberships } = await supabase
      .from("community_members")
      .select("community_id, communities(id, name, invite_code)")
      .eq("user_id", userId)
      .eq("status", "active");
    const row = (memberships || []).find(
      (m: any) => String(m.communities?.invite_code || "").trim() === code
    );
    if (!row?.communities?.id) return null;
    return { id: row.communities.id as string, name: (row.communities.name as string) || "community" };
  }

  async function joinInviteWithoutPrefModal(code: string, communityId: string) {
    setJoinError("");
    setLoading(true);
    const { error } = await supabase.rpc("join_community_by_invite", { p_invite_code: code });
    setLoading(false);
    if (error) {
      setJoinError(
        error.message?.includes("join_community_by_invite")
          ? "Join by code needs supabase-updates-15.sql run in Supabase."
          : error.message || "Could not join with that code"
      );
      return;
    }
    setShowJoin(false);
    setInviteCode("");
    router.push(`/communities/${communityId}`);
  }

  async function joinByCode(e: React.FormEvent) {
    e.preventDefault();
    setJoinError("");
    const code = inviteCode.trim();
    if (code.length !== 6) {
      setJoinError("Enter a 6-digit invite code");
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setJoinError("Sign in to join a community");
      return;
    }
    const { data: preview } = await supabase
      .from("communities")
      .select("id, name")
      .eq("invite_code", code)
      .maybeSingle();

    if (preview?.id && (await isActiveCommunityMember(preview.id, user.id))) {
      await joinInviteWithoutPrefModal(code, preview.id);
      return;
    }

    const existingByMembership = await findActiveMembershipByInviteCode(user.id, code);
    if (existingByMembership) {
      await joinInviteWithoutPrefModal(code, existingByMembership.id);
      return;
    }

    setJoinPrefModal({
      code,
      name: preview?.name || "community",
      communityId: preview?.id,
    });
  }

  async function completeJoinByCode(notificationPref: CommunityNotificationPref) {
    if (!joinPrefModal) return;
    setJoinError("");
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setJoinError("Sign in to join a community");
      setLoading(false);
      return;
    }
    if (
      joinPrefModal.communityId &&
      (await isActiveCommunityMember(joinPrefModal.communityId, user.id))
    ) {
      await joinInviteWithoutPrefModal(joinPrefModal.code, joinPrefModal.communityId);
      setJoinPrefModal(null);
      return;
    }
    const { data: communityId, error } = await supabase.rpc("join_community_by_invite", {
      p_invite_code: joinPrefModal.code,
    });
    if (error || !communityId) {
      setJoinError(
        error?.message?.includes("join_community_by_invite")
          ? "Join by code needs supabase-updates-15.sql run in Supabase."
          : error?.message || "Could not join with that code"
      );
      setLoading(false);
      return;
    }
    await updateCommunityMemberNotificationPref(supabase, communityId, user.id, notificationPref);
    setJoinPrefModal(null);
    setShowJoin(false);
    setInviteCode("");
    setLoading(false);
    router.push(`/communities/${communityId}`);
  }

  function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    setError("");
    setCropFile(file);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Name is required");
      return;
    }
    if (!description.trim()) {
      setError("Description is required");
      return;
    }
    if (!selectedTitle) {
      setError("Pick the movie or TV show this community is about");
      return;
    }

    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setError("You must be logged in");
      setLoading(false);
      return;
    }

    let avatarUrl = null;

    // Upload photo if selected
    if (avatarFile) {
      const path = `${user.id}/community-${Date.now()}.jpg`;
      const { error: uploadErr } = await supabase.storage
        .from("Avatars")
        .upload(path, avatarFile, { upsert: true, contentType: "image/jpeg" });

      if (uploadErr) {
        setError(uploadErr.message);
        setLoading(false);
        return;
      }
      const { data: urlData } = supabase.storage.from("Avatars").getPublicUrl(path);
      avatarUrl = urlData.publicUrl;
    }

    const insertPayload: Record<string, unknown> = {
      name: name.trim(),
      description: description.trim(),
      is_public: isPublic,
      created_by: user.id,
      tmdb_id: selectedTitle.id,
      media_type: selectedTitle.media_type,
      title_name: selectedTitle.title || selectedTitle.name,
    };
    if (avatarUrl) insertPayload.avatar_url = avatarUrl;

    let { data: newComm, error: insertError } = await supabase
      .from("communities")
      .insert(insertPayload)
      .select()
      .single();

    if (insertError && avatarUrl && insertError.message.includes("avatar_url")) {
      const { avatar_url: _ignored, ...withoutAvatar } = insertPayload;
      const fallback = await supabase
        .from("communities")
        .insert(withoutAvatar)
        .select()
        .single();
      newComm = fallback.data;
      insertError = fallback.error;
    }

    if (insertError) {
      setError(insertError.message);
      setLoading(false);
      return;
    }

    const { error: memberError } = await supabase.from("community_members").insert({
      community_id: newComm.id,
      user_id: user.id,
      role: "owner",
      status: "active",
    });
    if (memberError) {
      setError(
        memberError.message.includes("permission denied")
          ? "Community join, chat, and posts need supabase-updates-10.sql run in Supabase."
          : memberError.message
      );
      setLoading(false);
      return;
    }

    setShowCreate(false);
    setName("");
    setDescription("");
    setAvatarPreview(null);
    setAvatarFile(null);
    setSelectedTitle(null);
    setTitleQuery("");
    setLoading(false);
    router.push(`/communities/${newComm.id}`);
  }

  const displayedCommunities = viewMyCommunitiesOnly
    ? communities.filter((c) => myCommunityIds.has(c.id))
    : communities;

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-4 py-4 sm:py-10">
      <div className="cinema-card p-0 mb-6 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 sm:px-6 pt-4 sm:pt-6">
          <FlixxedLogo variant="sm" />
          <div className="flex gap-2 shrink-0">
            <button onClick={() => setShowCreate(true)} className="btn-outline-gold text-sm px-4" title="Create community">
              +
            </button>
            <button onClick={() => setShowJoin(true)} className="btn-gold text-sm">
              Join
            </button>
          </div>
        </div>
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-t border-[var(--border)]">
          <div className="flex items-center gap-3 sm:gap-6 min-h-[2.25rem] sm:min-h-[2.75rem] mb-3 sm:mb-4">
            <h1 className="text-2xl sm:text-3xl font-bold shrink-0">Communities</h1>
            {signedIn ? (
              <button
                type="button"
                onClick={() => setViewMyCommunitiesOnly((on) => !on)}
                className="flex-1 text-center text-base sm:text-lg text-gold hover:underline font-medium leading-snug px-1"
              >
                {viewMyCommunitiesOnly ? "View all communities" : "View my communities"}
              </button>
            ) : (
              <span className="flex-1" aria-hidden />
            )}
          </div>
          <p className="text-sm sm:text-base text-[var(--text-secondary)]">
            Public or private groups for discussion
          </p>
        </div>
      </div>

      {showJoin && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="cinema-card p-6 w-full max-w-sm">
            <h2 className="text-lg font-semibold mb-2 text-center">Join with invite code</h2>
            <p className="text-xs text-[var(--text-muted)] text-center mb-4">
              Enter the 6-digit code from a community profile.
            </p>
            {joinError && <p className="text-red-400 text-sm mb-3">{joinError}</p>}
            <form onSubmit={joinByCode} className="space-y-4">
              <input
                className="cinema-input text-center text-lg tracking-[0.4em] font-mono"
                placeholder="000000"
                value={inviteCode}
                maxLength={6}
                inputMode="numeric"
                onChange={(e) => setInviteCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
              <div className="flex gap-3">
                <button type="submit" disabled={loading || inviteCode.length !== 6} className="btn-gold flex-1">
                  Join
                </button>
                <button type="button" onClick={() => setShowJoin(false)} className="btn-outline-gold flex-1">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="cinema-card p-6 w-full max-w-md">
            <h2 className="text-xl font-semibold mb-6 text-center">Create Community</h2>

            {/* Big blue + photo upload */}
            <div className="flex justify-center mb-6">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="group relative w-28 h-28 rounded-2xl bg-[var(--blue-mid)] border-2 border-[var(--blue-accent)] hover:border-[var(--gold)] transition-all flex items-center justify-center overflow-hidden"
                style={{ background: "linear-gradient(135deg, #1a2740 0%, #2a3f5f 100%)" }}
              >
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Preview" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-4xl text-white/90 group-hover:scale-110 transition-transform">+</span>
                )}
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <span className="text-white text-xs font-medium">
                    {avatarPreview ? "Change" : "Upload photo"}
                  </span>
                </div>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoSelect}
              />
            </div>
            <p className="text-center text-xs text-[var(--text-muted)] mb-5">
              Optional — a default letter avatar is used if you skip this
            </p>

            {error && (
              <div className="mb-3 p-2 rounded bg-red-900/40 border border-red-700 text-red-200 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-sm mb-1 text-[var(--text-secondary)]">
                  Name <span className="text-red-400">*</span>
                </label>
                <input
                  className="cinema-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. A24 Forever"
                  required
                />
              </div>
              <div>
                <label className="block text-sm mb-1 text-[var(--text-secondary)]">
                  Description <span className="text-red-400">*</span>
                </label>
                <textarea
                  className="cinema-input min-h-[80px]"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What is this community about?"
                  required
                />
              </div>
              <div>
                <label className="block text-sm mb-1 text-[var(--text-secondary)]">
                  Movie or TV show <span className="text-red-400">*</span>
                </label>
                {selectedTitle ? (
                  <div className="flex items-center gap-3 cinema-card p-2">
                    <div className="w-10 h-14 bg-[var(--bg-elevated)] rounded overflow-hidden flex-shrink-0">
                      {selectedTitle.poster_path && (
                        <img src={posterUrl(selectedTitle.poster_path, "w185") || ""} alt="" className="w-full h-full object-cover" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{selectedTitle.title || selectedTitle.name}</p>
                      <p className="text-xs text-[var(--text-muted)] capitalize">{selectedTitle.media_type}</p>
                    </div>
                    <button type="button" onClick={() => setSelectedTitle(null)} className="text-xs text-gold">Change</button>
                  </div>
                ) : (
                  <>
                    <input
                      className="cinema-input"
                      value={titleQuery}
                      onChange={(e) => setTitleQuery(e.target.value)}
                      placeholder="Search for a movie or show"
                    />
                    {titleResults.length > 0 && (
                      <div className="mt-2 max-h-48 overflow-y-auto space-y-1">
                        {titleResults.map((item) => (
                          <button
                            type="button"
                            key={`${item.media_type}-${item.id}`}
                            onClick={() => {
                              setSelectedTitle(item);
                              setTitleQuery("");
                            }}
                            className="w-full flex items-center gap-3 p-2 rounded hover:bg-[var(--bg-elevated)] text-left"
                          >
                            <div className="w-8 h-12 bg-[var(--bg-elevated)] rounded overflow-hidden flex-shrink-0">
                              {item.poster_path && (
                                <img src={posterUrl(item.poster_path, "w185") || ""} alt="" className="w-full h-full object-cover" />
                              )}
                            </div>
                            <span className="text-sm">{item.title || item.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
              <div>
                <label className="block text-sm mb-2 text-[var(--text-secondary)]">Type</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer text-sm">
                    <input type="radio" checked={isPublic} onChange={() => setIsPublic(true)} />
                    Public
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-sm">
                    <input type="radio" checked={!isPublic} onChange={() => setIsPublic(false)} />
                    Private (request to join)
                  </label>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={loading} className="btn-gold flex-1 disabled:opacity-60">
                  {loading ? "Creating..." : "Create"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreate(false);
                    setAvatarPreview(null);
                    setAvatarFile(null);
                    setCropFile(null);
                  }}
                  className="btn-outline-gold flex-1"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {cropFile && (
        <AvatarCropModal
          file={cropFile}
          shape="square"
          title="Centre your community picture"
          onCancel={() => setCropFile(null)}
          onConfirm={(blob) => {
            setAvatarFile(blob);
            setCropFile(null);
          }}
        />
      )}

      {joinPrefModal && (
        <JoinCommunityModal
          communityName={joinPrefModal.name}
          onCancel={() => setJoinPrefModal(null)}
          onConfirm={(pref) => completeJoinByCode(pref)}
        />
      )}

      <div className="space-y-4">
        {listLoading ? (
          <BrandLoading label="Loading communities..." />
        ) : listError ? (
          <p className="text-center text-red-400 py-12 text-sm">{listError}</p>
        ) : displayedCommunities.length === 0 ? (
          <p className="text-center text-[var(--text-muted)] py-12">
            {viewMyCommunitiesOnly
              ? "You are not in any communities yet. Join with an invite code or browse public groups below."
              : "No communities yet. Create the first one!"}
          </p>
        ) : (
          displayedCommunities.map((c) => (
            <Link
              key={c.id}
              href={`/communities/${c.id}`}
              className="cinema-card p-5 block hover:border-[var(--border-gold)] transition-colors"
            >
              <div className="flex items-start gap-4">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center text-lg text-gold flex-shrink-0 overflow-hidden"
                  style={c.avatar_url ? undefined : { background: "linear-gradient(135deg, #1a2740 0%, #2a3f5f 100%)" }}
                >
                  {c.avatar_url ? (
                    <img src={c.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    c.name?.[0]?.toUpperCase() || "C"
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-lg">{c.name}</h3>
                    <span className={`text-xs px-2 py-0.5 rounded ${c.is_public ? "bg-[var(--blue-mid)] text-[var(--text-secondary)]" : "bg-[var(--gold-glow)] text-gold"}`}>
                      {c.is_public ? "Public" : "Private"}
                    </span>
                  </div>
                  {c.title_name && <p className="text-xs text-gold mb-1">About {c.title_name}</p>}
                  <p className="text-sm text-[var(--text-secondary)] line-clamp-2">{c.description}</p>
                </div>
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
