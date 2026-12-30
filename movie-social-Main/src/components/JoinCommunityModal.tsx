"use client";

import { useEffect, useState } from "react";
import {
  COMMUNITY_MENTION_HINT,
  COMMUNITY_NOTIFICATION_OPTIONS,
  type CommunityNotificationPref,
} from "@/lib/communityNotificationPref";

interface Props {
  communityName: string;
  initialPref?: CommunityNotificationPref;
  title?: string;
  subtitle?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: (notificationPref: CommunityNotificationPref) => void | Promise<void>;
}

export default function JoinCommunityModal({
  communityName,
  initialPref = "all",
  title,
  subtitle,
  confirmLabel,
  onCancel,
  onConfirm,
}: Props) {
  const [pref, setPref] = useState<CommunityNotificationPref>(initialPref);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPref(initialPref);
  }, [initialPref]);

  async function join() {
    setBusy(true);
    try {
      await onConfirm(pref);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[88] bg-black/70 flex items-center justify-center p-4" onClick={onCancel}>
      <div
        className="cinema-card p-6 w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby="join-community-title"
      >
        <h2 id="join-community-title" className="text-lg font-semibold mb-1">
          {title ?? `Join ${communityName}`}
        </h2>
        <p className="text-sm text-[var(--text-secondary)] mb-4">
          {subtitle ??
            "Choose what you want to see in your notification bell for this community."}
        </p>
        <label className="block text-sm text-[var(--text-secondary)] mb-1.5" htmlFor="community-notif-pref">
          Notifications
        </label>
        <select
          id="community-notif-pref"
          value={pref}
          onChange={(e) => setPref(e.target.value as CommunityNotificationPref)}
          className="w-full bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-[var(--gold)] mb-1"
        >
          {COMMUNITY_NOTIFICATION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        {pref !== "none" && (
          <p className="text-[0.7rem] leading-snug text-[var(--text-muted)] mb-2">{COMMUNITY_MENTION_HINT}</p>
        )}
        <p className="text-xs text-[var(--text-muted)] mb-5 min-h-[2.5rem]">
          {COMMUNITY_NOTIFICATION_OPTIONS.find((o) => o.value === pref)?.description}
        </p>
        <div className="flex gap-3 justify-end">
          <button type="button" onClick={onCancel} className="btn-outline-gold text-sm">
            Cancel
          </button>
          <button type="button" onClick={() => void join()} disabled={busy} className="btn-gold text-sm disabled:opacity-60">
            {busy ? (confirmLabel ? "Saving…" : "Joining…") : confirmLabel ?? "Join community"}
          </button>
        </div>
      </div>
    </div>
  );
}