"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import TitlePosterRow from "@/components/TitlePosterRow";

interface SpotlightPayload {
  available: boolean;
  headingType?: "because_you_liked" | "because_you_watched" | "genre" | "top";
  heading?: string;
  seeMoreHref?: string;
  results?: any[];
}

export default function PersonalizedSpotlight() {
  const [data, setData] = useState<SpotlightPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetch("/api/recommendations/spotlight")
      .then((res) => res.json())
      .then((payload: SpotlightPayload) => setData(payload))
      .catch(() => setData({ available: false }))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <section className="mb-14">
        <div className="flex items-center justify-between gap-3 mb-5">
          <h2 className="text-xl font-semibold flex items-center gap-2 min-w-0">
            <span className="w-1 h-5 bg-[var(--gold)] rounded-full shrink-0" />
            <span className="text-[var(--text-muted)] truncate">Loading picks…</span>
          </h2>
        </div>
      </section>
    );
  }

  if (!data?.available || !data.heading || !(data.results?.length)) {
    return null;
  }

  return (
    <section className="mb-14">
      <div className="flex items-center justify-between gap-3 mb-5">
        <h2 className="text-xl font-semibold flex items-center gap-2 min-w-0">
          <span className="w-1 h-5 bg-[var(--gold)] rounded-full shrink-0" />
          <span className="truncate">{data.heading}</span>
        </h2>
        {data.seeMoreHref && (
          <Link href={data.seeMoreHref} className="text-sm text-gold hover:underline shrink-0">
            See more →
          </Link>
        )}
      </div>
      <TitlePosterRow items={data.results} />
    </section>
  );
}