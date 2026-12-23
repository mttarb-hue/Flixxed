"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createClient } from "@/lib/supabase/client";
import {
  PRESENCE_STALE_MS,
  presenceFromRow,
  type PresenceStatus,
} from "@/lib/presence";

type PresenceMap = Record<string, PresenceStatus>;

const PresenceContext = createContext<{
  map: PresenceMap;
  watch: (userIds: string[]) => void;
  getStatus: (userId?: string | null) => PresenceStatus;
}>({
  map: {},
  watch: () => {},
  getStatus: () => "offline",
});

export function usePresence(userId?: string | null) {
  const ctx = useContext(PresenceContext);
  useEffect(() => {
    if (userId) ctx.watch([userId]);
  }, [ctx, userId]);
  return ctx.getStatus(userId);
}

export function usePresenceBatch(userIds: string[]) {
  const ctx = useContext(PresenceContext);
  const key = userIds.filter(Boolean).sort().join(",");
  useEffect(() => {
    if (!key) return;
    ctx.watch(key.split(","));
  }, [ctx, key]);
}

export default function PresenceProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [map, setMap] = useState<PresenceMap>({});
  const watched = useRef(new Set<string>());
  const intervalRef = useRef<number | null>(null);

  const publishSelf = useCallback(
    async (status: "online" | "idle" | "offline") => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const now = new Date().toISOString();
      await supabase.from("user_presence").upsert({
        user_id: user.id,
        status,
        last_seen: now,
        updated_at: now,
      });
    },
    [supabase]
  );

  useEffect(() => {
    let cancelled = false;

    async function tick() {
      if (cancelled) return;
      const hidden = document.visibilityState !== "visible";
      await publishSelf(hidden ? "idle" : "online");
    }

    void tick();
    intervalRef.current = window.setInterval(() => void tick(), 25000);

    function onVis() {
      void tick();
    }
    function onUnload() {
      const blob = new Blob([JSON.stringify({ status: "offline" })], { type: "application/json" });
      navigator.sendBeacon?.("/api/presence", blob);
    }

    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onUnload);

    return () => {
      cancelled = true;
      if (intervalRef.current) window.clearInterval(intervalRef.current);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onUnload);
      void publishSelf("offline");
    };
  }, [publishSelf]);

  const refreshWatched = useCallback(async () => {
    const ids = [...watched.current];
    if (ids.length === 0) return;
    const { data } = await supabase
      .from("user_presence")
      .select("user_id, status, last_seen")
      .in("user_id", ids);
    const now = Date.now();
    const next: PresenceMap = {};
    ids.forEach((id) => {
      const row = (data || []).find((r) => r.user_id === id);
      next[id] = presenceFromRow(row, now);
    });
    setMap((current) => ({ ...current, ...next }));
  }, [supabase]);

  useEffect(() => {
    const timer = window.setInterval(() => void refreshWatched(), PRESENCE_STALE_MS / 2);
    return () => window.clearInterval(timer);
  }, [refreshWatched]);

  const watch = useCallback(
    (userIds: string[]) => {
      let changed = false;
      userIds.forEach((id) => {
        if (id && !watched.current.has(id)) {
          watched.current.add(id);
          changed = true;
        }
      });
      if (changed) void refreshWatched();
    },
    [refreshWatched]
  );

  const getStatus = useCallback(
    (userId?: string | null): PresenceStatus => {
      if (!userId) return "offline";
      return map[userId] || "offline";
    },
    [map]
  );

  const value = useMemo(() => ({ map, watch, getStatus }), [map, watch, getStatus]);

  return <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>;
}