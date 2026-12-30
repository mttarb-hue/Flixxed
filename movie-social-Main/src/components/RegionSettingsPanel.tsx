"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { WATCH_REGIONS, watchRegionLabel } from "@/lib/watchRegions";

interface Props {
  userId: string;
  variant?: "page" | "modal";
  onSaved?: (region: string) => void;
}

export default function RegionSettingsPanel({ userId, variant = "page", onSaved }: Props) {
  const supabase = createClient();
  const [region, setRegion] = useState("US");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    void (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("watch_region")
        .eq("id", userId)
        .maybeSingle();
      if (data?.watch_region) setRegion(data.watch_region);
      setLoading(false);
    })();
  }, [userId]);

  async function save() {
    setSaving(true);
    setError("");
    setMessage("");
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ watch_region: region })
      .eq("id", userId);
    setSaving(false);
    if (updateError) {
      if (updateError.message.includes("watch_region")) {
        setError("Run supabase-updates-25.sql in Supabase to enable region settings.");
      } else {
        setError(updateError.message);
      }
      return;
    }
    setMessage(variant === "page" ? `Region set to ${watchRegionLabel(region)}.` : "");
    onSaved?.(region);
  }

  if (loading) {
    return <p className="text-sm text-[var(--text-muted)]">Loading region…</p>;
  }

  return (
    <div className={variant === "page" ? "max-w-md" : ""}>
      {variant === "page" && (
        <>
          <h2 className="text-lg font-semibold mb-1">Streaming region</h2>
          <p className="text-sm text-[var(--text-secondary)] mb-5">
            We use this to show which services offer each movie or TV show in your country.
          </p>
        </>
      )}
      {variant === "modal" && (
        <p className="text-sm text-[var(--text-secondary)] mb-5">
          This helps us show which streaming services carry each movie or TV show in your country.
        </p>
      )}
      <label className="block text-sm text-[var(--text-secondary)] mb-1.5" htmlFor="watch-region-select">
        Country / region
      </label>
      <select
        id="watch-region-select"
        value={region}
        onChange={(e) => setRegion(e.target.value)}
        className="w-full bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-primary)] rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:border-[var(--gold)] mb-4"
      >
        {WATCH_REGIONS.map((r) => (
          <option key={r.code} value={r.code}>
            {r.label}
          </option>
        ))}
      </select>
      {error && <p className="text-red-400 text-sm mb-3">{error}</p>}
      {message && <p className="text-green-400/90 text-sm mb-3">{message}</p>}
      <button type="button" onClick={() => void save()} disabled={saving} className="btn-gold px-6 py-2.5 disabled:opacity-60">
        {saving ? "Saving…" : variant === "modal" ? "Continue" : "Save region"}
      </button>
    </div>
  );
}