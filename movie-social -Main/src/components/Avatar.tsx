"use client";

import { useEffect, useState } from "react";
import { usePresence } from "@/components/PresenceProvider";
import { createClient } from "@/lib/supabase/client";
import { presenceDotClass, presenceLabel, type PresenceStatus } from "@/lib/presence";

interface AvatarProps {
  url?: string | null;
  name?: string | null;
  size?: number;
  className?: string;
  presenceUserId?: string | null;
  presenceStatus?: PresenceStatus;
  showPresence?: boolean;
}

export default function Avatar({
  url,
  name,
  size = 36,
  className = "",
  presenceUserId,
  presenceStatus,
  showPresence = true,
}: AvatarProps) {
  const letter = (name || "U").trim()[0]?.toUpperCase() || "U";
  const [selfId, setSelfId] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getUser().then(({ data }) => setSelfId(data.user?.id ?? null));
  }, []);

  const presenceTarget =
    showPresence && presenceUserId && presenceUserId !== selfId ? presenceUserId : null;
  const liveStatus = usePresence(presenceTarget);
  const status = presenceStatus ?? liveStatus;
  const dot = Math.max(8, Math.round(size * 0.22));

  return (
    <span className="relative inline-flex flex-shrink-0">
      <div
        className={`rounded-full bg-[var(--blue-mid)] border border-[var(--border-gold)] flex items-center justify-center text-gold font-medium overflow-hidden ${className}`}
        style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.38)) }}
      >
        {url ? (
          <img src={url} alt="" className="w-full h-full object-cover" />
        ) : (
          letter
        )}
      </div>
      {presenceTarget && (
        <span
          className={`absolute rounded-full border-2 border-[var(--bg-secondary)] ${presenceDotClass(status)}`}
          style={{
            width: dot,
            height: dot,
            right: 0,
            bottom: 0,
          }}
          title={presenceLabel(status)}
          aria-label={presenceLabel(status)}
        />
      )}
    </span>
  );
}
