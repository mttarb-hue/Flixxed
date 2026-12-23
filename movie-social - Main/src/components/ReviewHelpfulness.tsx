"use client";

import type { HelpfulnessVote } from "@/lib/reviewEngagement";

interface Props {
  vote: HelpfulnessVote | null;
  onVote: (vote: HelpfulnessVote) => void;
  onReport?: () => void;
}

export default function ReviewHelpfulness({ vote, onVote, onReport }: Props) {
  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center justify-end gap-1.5">
        <p className="text-[11px] sm:text-xs text-[var(--text-muted)] text-right leading-tight whitespace-nowrap">
          Did you find this review helpful?
        </p>
        <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Yes, this review was helpful"
          aria-pressed={vote === 1}
          onClick={() => onVote(1)}
          className={`hover-action-icon w-7 h-7 rounded-full border flex items-center justify-center transition-colors ${
            vote === 1
              ? "bg-green-600 border-green-500 text-white"
              : "border-[var(--border)] text-[var(--text-muted)] hover:border-green-500 hover:text-green-400"
          }`}
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill={vote === 1 ? "currentColor" : "none"} stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M14 9V5a3 3 0 00-3-3l-4 9v11h11.28a2 2 0 002-1.7l1.38-9a2 2 0 00-2-2.3H14zM7 22H4a2 2 0 01-2-2v-7a2 2 0 012-2h3"
            />
          </svg>
        </button>
        <button
          type="button"
          aria-label="No, this review was not helpful"
          aria-pressed={vote === -1}
          onClick={() => onVote(-1)}
          className={`hover-action-icon w-7 h-7 rounded-full border flex items-center justify-center transition-colors ${
            vote === -1
              ? "bg-red-600 border-red-500 text-white"
              : "border-[var(--border)] text-[var(--text-muted)] hover:border-red-500 hover:text-red-400"
          }`}
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill={vote === -1 ? "currentColor" : "none"} stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M10 15v4a3 3 0 003 3l4-9V2H5.72a2 2 0 00-2 1.7l-1.38 9a2 2 0 002 2.3H10zM17 2h3a2 2 0 012 2v7a2 2 0 01-2 2h-3"
            />
          </svg>
        </button>
        </div>
      </div>
      {onReport && (
        <button
          type="button"
          onClick={onReport}
          className="hover-action-text text-[11px] text-[#ff2a2a]"
        >
          Report this review
        </button>
      )}
    </div>
  );
}
