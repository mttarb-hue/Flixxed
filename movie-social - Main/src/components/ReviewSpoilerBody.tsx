"use client";

import { useState } from "react";

interface ReviewSpoilerBodyProps {
  body: string;
  containsSpoilers?: boolean | null;
  alwaysVisible?: boolean;
  className?: string;
}

export default function ReviewSpoilerBody({
  body,
  containsSpoilers,
  alwaysVisible = false,
  className = "text-sm text-[var(--text-secondary)] whitespace-pre-wrap",
}: ReviewSpoilerBodyProps) {
  const [revealed, setRevealed] = useState(() => alwaysVisible || !containsSpoilers);
  const flagged = !!containsSpoilers;

  if (!body.trim()) return null;

  if (!flagged || revealed || alwaysVisible) {
    return (
      <div className="relative group/spoiler">
        {flagged && !alwaysVisible && (
          <button
            type="button"
            onClick={() => setRevealed(false)}
            className="absolute top-0 right-0 p-1 rounded text-[var(--text-muted)] hover:text-gold"
            aria-label="Hide spoilers"
            title="Hide spoilers"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
              />
            </svg>
          </button>
        )}
        <p className={className}>{body}</p>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setRevealed(true)}
      className="w-full text-left rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm text-[var(--text-muted)] hover:border-[var(--gold)] hover:text-[var(--text-secondary)] transition-colors"
    >
      This review contains spoilers, tap to see here
    </button>
  );
}

export function ReviewSpoilerPreview({
  body,
  containsSpoilers,
}: {
  body?: string | null;
  containsSpoilers?: boolean | null;
}) {
  if (!body?.trim()) {
    return <p className="text-sm text-[var(--text-muted)] italic">Rating only</p>;
  }
  if (containsSpoilers) {
    return (
      <p className="text-sm text-[var(--text-muted)] italic">This review contains spoilers.</p>
    );
  }
  return <p className="text-sm text-[var(--text-secondary)] line-clamp-2">{body}</p>;
}