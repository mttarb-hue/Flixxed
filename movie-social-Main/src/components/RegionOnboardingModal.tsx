"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { WATCH_REGIONS } from "@/lib/watchRegions";

interface Props {
  userId: string;
  initialRegion?: string | null;
  onSaved: (region: string) => void;
}

export default function RegionOnboardingModal({ userId, initialRegion, onSaved }: Props) {
  const supabase = createClient();
  const [region, setRegion] = useState(initialRegion || "US");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setSaving(true);
    setError("");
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
    onSaved(region);
  }

  return (
    <div className="fixed inset-0 z-[90] bg-black/75 flex items-center justify-center p-4">
      <div className="cinema-card p-6 sm:p-8 w-full max-w-md" role="dialog" aria-labelledby="region-modal-title">
        <h2 id="region-modal-title" className="text-xl font-semibold mb-2">
          Which region are you in?
        </h2>
        <p className="text-sm text-[var(--text-secondary)] mb-5">
          This helps us show which streaming services carry each movie or TV show in your country.
        </p>
        <label className="block text-sm text-[var(--text-secondary)] mb-1.5" htmlFor="watch-region">
          Country / region
        </label>
        <select
          id="watch-region"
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
        <button type="button" onClick={() => void save()} disabled={saving} className="w-full btn-gold py-3 disabled:opacity-60">
          {saving ? "Saving…" : "Continue"}
        </button>
      </div>
    </div>
  );
}