"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  CHAT_REACTION_EMOJIS,
  type ChatReactionEmoji,
  type ChatReactionSummary,
} from "@/lib/chatReactions";

function ReactionSmileyIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" strokeWidth={1.6} />
      <circle cx="9.25" cy="10" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="14.75" cy="10" r="0.9" fill="currentColor" stroke="none" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M9 14.25c.85.85 1.95 1.25 3 1.25s2.15-.4 3-1.25" />
    </svg>
  );
}

interface Props {
  summary: ChatReactionSummary;
  onPick: (emoji: ChatReactionEmoji) => void;
  disabled?: boolean;
  /** DM bubble: smiley top-right, chips under text. Live chat: use inline + chips together. */
  placement?: "top-right" | "community" | "inline" | "chips";
  children?: ReactNode;
  className?: string;
}

export default function ChatReactions({
  summary,
  onPick,
  disabled,
  placement = "top-right",
  children,
  className = "",
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const activeEmojis = CHAT_REACTION_EMOJIS.filter((emoji) => (summary.counts[emoji] || 0) > 0);

  const chipButtons = activeEmojis.map((emoji) => (
    <button
      key={emoji}
      type="button"
      disabled={disabled}
      aria-label={`React ${emoji}`}
      aria-pressed={summary.mine === emoji}
      onClick={() => onPick(emoji)}
      className={`text-xs px-1.5 py-0.5 rounded-full border transition-colors ${
        summary.mine === emoji
          ? "border-[var(--gold)] bg-[var(--bg-elevated)]"
          : "border-[var(--border)] hover:border-[var(--gold)]"
      }`}
    >
      <span>{emoji}</span>
      <span className="ml-0.5 text-[10px] text-[var(--text-muted)]">{summary.counts[emoji]}</span>
    </button>
  ));

  const pickerAbove = placement === "community" || placement === "inline";

  const picker = open && !disabled && (
    <div
      className={`absolute z-30 grid grid-cols-5 gap-0.5 p-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] shadow-lg right-0 w-[calc(100vw-2rem)] max-w-[11rem] ${
        pickerAbove ? "bottom-full mb-1" : "top-7"
      }`}
    >
      {CHAT_REACTION_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-label={`React ${emoji}`}
          aria-pressed={summary.mine === emoji}
          onClick={() => {
            onPick(emoji);
            setOpen(false);
          }}
          className={`w-8 h-8 rounded-md text-base hover:bg-[var(--bg-elevated)] ${
            summary.mine === emoji ? "bg-[var(--bg-elevated)] ring-1 ring-[var(--gold)]" : ""
          }`}
        >
          {emoji}
        </button>
      ))}
    </div>
  );

  const smileyButton = (
    <button
      type="button"
      disabled={disabled}
      aria-label="Add reaction"
      aria-expanded={open}
      onClick={() => setOpen((value) => !value)}
      className={`chat-reaction-trigger text-[#888] hover:scale-125 active:scale-125 transition-[transform,color] duration-150 shrink-0 touch-manipulation flex items-center justify-center ${
        open ? "text-[var(--gold)]" : ""
      } ${
        placement === "inline"
          ? "min-w-[1.75rem] min-h-[1.75rem] -my-0.5 origin-center"
          : "origin-top-right min-w-[2.25rem] min-h-[2.25rem] sm:min-w-0 sm:min-h-0"
      }`}
    >
      <ReactionSmileyIcon className="w-3.5 h-3.5" />
    </button>
  );

  const chipsRow =
    activeEmojis.length > 0 ? (
      <div className="flex flex-wrap items-center gap-1 mt-1.5">{chipButtons}</div>
    ) : null;

  if (placement === "inline") {
    return (
      <span ref={rootRef} className="relative inline-flex align-middle">
        {smileyButton}
        {picker}
      </span>
    );
  }

  if (placement === "chips") {
    return chipsRow;
  }

  if (placement === "community") {
    return (
      <div className={`relative pr-8 sm:pr-7 ${className}`}>
        <div ref={rootRef} className="absolute top-0 right-0 z-20">
          {smileyButton}
          {picker}
        </div>
        {children}
        {chipsRow}
      </div>
    );
  }

  return (
    <>
      <div ref={rootRef} className="absolute top-1 right-1 z-20">
        {smileyButton}
        {picker}
      </div>
      {chipsRow && <div className="flex flex-wrap items-center gap-1 mt-1.5 pr-8 sm:pr-6">{chipButtons}</div>}
    </>
  );
}