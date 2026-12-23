"use client";

import { useRef, useState } from "react";

interface Props {
  value: number;
  onChange: (v: number) => void;
  size?: "sm" | "md" | "lg";
}

function ratingFromPointer(clientX: number, rect: DOMRect) {
  const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  const raw = ratio * 5;
  const stepped = Math.ceil(raw * 4) / 4;
  return Math.min(5, Math.max(0.25, stepped));
}

export default function StarRating({ value, onChange, size = "md" }: Props) {
  const [hover, setHover] = useState(0);
  const [dragging, setDragging] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);

  const sizeClass = size === "sm" ? "text-xl" : size === "lg" ? "text-4xl" : "text-3xl";
  const display = hover || value;

  function updateFromEvent(clientX: number, commit: boolean) {
    const rect = rowRef.current?.getBoundingClientRect();
    if (!rect) return;
    const next = ratingFromPointer(clientX, rect);
    setHover(next);
    if (commit || dragging) onChange(next);
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div
        ref={rowRef}
        className="flex gap-1 cursor-pointer select-none touch-none"
        onMouseLeave={() => {
          if (!dragging) setHover(0);
        }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          setDragging(true);
          updateFromEvent(e.clientX, true);
        }}
        onPointerMove={(e) => {
          updateFromEvent(e.clientX, dragging);
        }}
        onPointerUp={(e) => {
          updateFromEvent(e.clientX, true);
          setDragging(false);
        }}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const fill = Math.min(1, Math.max(0, display - (star - 1)));
          return (
            <span
              key={star}
              className={`relative ${sizeClass} leading-none`}
              aria-label={`${star} stars`}
            >
              <span className="text-[var(--text-muted)]">★</span>
              <span
                className="absolute left-0 top-0 overflow-hidden text-gold"
                style={{ width: `${fill * 100}%` }}
              >
                ★
              </span>
            </span>
          );
        })}
      </div>
      {value > 0 && (
        <span className="text-sm text-gold font-medium">{value.toFixed(2)} ★</span>
      )}
    </div>
  );
}
