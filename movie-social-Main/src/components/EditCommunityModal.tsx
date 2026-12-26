"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AvatarCropModal from "@/components/AvatarCropModal";

interface Community {
  id: string;
  name: string;
  description: string | null;
  avatar_url?: string | null;
}

interface EditCommunityModalProps {
  community: Community;
  userId: string;
  onClose: () => void;
  onSaved: (updated: Community) => void;
}

export default function EditCommunityModal({
  community,
  userId,
  onClose,
  onSaved,
}: EditCommunityModalProps) {
  const supabase = createClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(community.name);
  const [description, setDescription] = useState(community.description || "");
  const [avatarPreview, setAvatarPreview] = useState<string | null>(community.avatar_url || null);
  const [avatarFile, setAvatarFile] = useState<Blob | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview(community.avatar_url || null);
      return;
    }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile, community.avatar_url]);

  function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    setError("");
    setCropFile(file);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Name is required.");
      return;
    }
    if (!description.trim()) {
      setError("Description is required.");
      return;
    }

    setSaving(true);
    setError("");

    let avatarUrl = community.avatar_url || null;
    if (avatarFile) {
      const path = `${userId}/community-${community.id}-${Date.now()}.jpg`;
      const { error: uploadErr } = await supabase.storage
        .from("Avatars")
        .upload(path, avatarFile, { upsert: true, contentType: "image/jpeg" });
      if (uploadErr) {
        setError(uploadErr.message);
        setSaving(false);
        return;
      }
      const { data: urlData } = supabase.storage.from("Avatars").getPublicUrl(path);
      avatarUrl = urlData.publicUrl;
    }

    const payload = {
      name: name.trim(),
      description: description.trim(),
      avatar_url: avatarUrl,
    };

    let { data, error: updateError } = await supabase
      .from("communities")
      .update(payload)
      .eq("id", community.id)
      .select("*")
      .single();

    if (updateError && updateError.message.includes("avatar_url")) {
      const { avatar_url: _ignored, ...withoutAvatar } = payload;
      const fallback = await supabase
        .from("communities")
        .update(withoutAvatar)
        .eq("id", community.id)
        .select("*")
        .single();
      data = fallback.data;
      updateError = fallback.error;
      if (!updateError && avatarFile) {
        setError("Community photos need supabase-updates-14.sql run in Supabase.");
        setSaving(false);
        return;
      }
    }

    if (updateError) {
      if (
        updateError.message.includes("permission denied") ||
        updateError.message.includes("row-level security")
      ) {
        setError("Admins need supabase-updates-14.sql run in Supabase to edit communities.");
      } else {
        setError(updateError.message);
      }
      setSaving(false);
      return;
    }

    if (data) onSaved(data);
    onClose();
    setSaving(false);
  }

  return (
    <>
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="cinema-card p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold">Edit community</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-2xl text-[var(--text-muted)] hover:text-white leading-none"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="flex justify-center mb-5">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="group relative w-28 h-28 rounded-2xl bg-[var(--blue-mid)] border-2 border-[var(--blue-accent)] hover:border-[var(--gold)] transition-all flex items-center justify-center overflow-hidden"
            style={{ background: "linear-gradient(135deg, #1a2740 0%, #2a3f5f 100%)" }}
          >
            {avatarPreview ? (
              <img src={avatarPreview} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="text-4xl text-white/90 group-hover:scale-110 transition-transform">
                {name?.[0]?.toUpperCase() || "C"}
              </span>
            )}
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <span className="text-white text-xs font-medium">Change photo</span>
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

        {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div>
            <label className="block text-sm mb-1 text-[var(--text-secondary)]">Name</label>
            <input
              className="cinema-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-sm mb-1 text-[var(--text-secondary)]">Bio</label>
            <textarea
              className="cinema-input min-h-[100px]"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this community about?"
              required
            />
          </div>
          <div className="flex gap-3 pt-2">
            <button type="submit" disabled={saving} className="btn-gold flex-1">
              {saving ? "Saving..." : "Save changes"}
            </button>
            <button type="button" onClick={onClose} className="btn-outline-gold flex-1">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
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
    </>
  );
}