"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import RegionSettingsPanel from "@/components/RegionSettingsPanel";

const TABS = [
  { id: "region", label: "Region" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function SettingsPage() {
  const supabase = createClient();
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("region");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        router.push("/auth");
        return;
      }
      setUserId(user.id);
      setLoading(false);
    });
  }, [router]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center text-[var(--text-muted)]">Loading settings…</div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <h1 className="text-2xl sm:text-3xl font-bold mb-6">Settings</h1>

      <div className="flex flex-col sm:flex-row gap-6 min-w-0">
        <nav className="flex sm:flex-col gap-2 sm:w-40 shrink-0 overflow-x-auto pb-1 sm:pb-0" aria-label="Settings sections">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`text-left px-4 py-2.5 rounded-lg text-sm whitespace-nowrap transition-colors ${
                tab === item.id
                  ? "bg-[var(--gold-glow)] text-gold border border-[var(--border-gold)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] border border-transparent"
              }`}
            >
              {item.label}
            </button>
          ))}
          <Link
            href="/privacy"
            className="px-4 py-2.5 rounded-lg text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] whitespace-nowrap"
          >
            Privacy Policy
          </Link>
          <Link
            href="/terms"
            className="px-4 py-2.5 rounded-lg text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] whitespace-nowrap"
          >
            Terms &amp; Conditions
          </Link>
        </nav>

        <div className="cinema-card p-5 sm:p-6 flex-1 min-w-0">
          {tab === "region" && userId && <RegionSettingsPanel userId={userId} variant="page" />}
        </div>
      </div>
    </div>
  );
}