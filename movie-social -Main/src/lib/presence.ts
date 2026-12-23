export type PresenceStatus = "online" | "idle" | "offline";

export const PRESENCE_STALE_MS = 2 * 60 * 1000;

export function presenceFromRow(
  row: { status?: string | null; last_seen?: string | null } | null | undefined,
  now = Date.now()
): PresenceStatus {
  if (!row?.last_seen) return "offline";
  const seen = new Date(row.last_seen).getTime();
  if (Number.isNaN(seen) || now - seen > PRESENCE_STALE_MS) return "offline";
  if (row.status === "online") return "online";
  if (row.status === "idle") return "idle";
  return "offline";
}

export function presenceLabel(status: PresenceStatus) {
  if (status === "online") return "Online";
  if (status === "idle") return "Has this tab open";
  return "Offline";
}

/** Small caption under avatars on profile pages only */
export function presenceProfileCaption(status: PresenceStatus) {
  if (status === "online") return "online";
  if (status === "idle") return "has this tab open";
  return "offline";
}

export function presenceTextClass(status: PresenceStatus) {
  if (status === "online") return "text-emerald-400";
  if (status === "idle") return "text-yellow-400";
  return "text-red-400";
}

export function presenceDotClass(status: PresenceStatus) {
  if (status === "online") return "bg-emerald-500";
  if (status === "idle") return "bg-yellow-400";
  return "bg-red-500";
}