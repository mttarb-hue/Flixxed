"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface AvatarCropModalProps {
  file: File;
  onCancel: () => void;
  onConfirm: (blob: Blob) => void;
  shape?: "circle" | "square";
  title?: string;
}

export default function AvatarCropModal({
  file,
  onCancel,
  onConfirm,
  shape = "circle",
  title = "Centre your profile picture",
}: AvatarCropModalProps) {
  const [src, setSrc] = useState("");
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [natural, setNatural] = useState({ w: 1, h: 1 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const size = 240;

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function clamp(next: { x: number; y: number }, nextZoom = zoom) {
    const scale = Math.max(size / natural.w, size / natural.h) * nextZoom;
    const drawW = natural.w * scale;
    const drawH = natural.h * scale;
    const maxX = Math.max(0, (drawW - size) / 2);
    const maxY = Math.max(0, (drawH - size) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, next.x)),
      y: Math.min(maxY, Math.max(-maxY, next.y)),
    };
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    setOffset(
      clamp({
        x: drag.current.ox + (e.clientX - drag.current.x),
        y: drag.current.oy + (e.clientY - drag.current.y),
      })
    );
  }

  function onPointerUp() {
    drag.current = null;
  }

  async function confirm() {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const scale = Math.max(size / natural.w, size / natural.h) * zoom;
    const drawW = natural.w * scale;
    const drawH = natural.h * scale;
    const left = (size - drawW) / 2 + offset.x;
    const top = (size - drawH) / 2 + offset.y;
    const ratio = 512 / size;

    ctx.fillStyle = "#0a0c12";
    ctx.fillRect(0, 0, 512, 512);
    ctx.drawImage(image, left * ratio, top * ratio, drawW * ratio, drawH * ratio);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (blob) onConfirm(blob);
  }

  if (typeof document === "undefined") return null;

  const scale = Math.max(size / natural.w, size / natural.h) * zoom;
  const drawW = natural.w * scale;
  const drawH = natural.h * scale;

  return createPortal(
    <div className="fixed inset-0 z-[90] bg-black/70 flex items-center justify-center p-4">
      <div className="cinema-card p-6 w-full max-w-sm text-center">
        <h2 className="text-lg font-semibold mb-2">{title}</h2>
        <p className="text-sm text-[var(--text-secondary)] mb-4">Drag the photo with your mouse to choose how it is centred.</p>
        <div
          className={`relative mx-auto mb-4 overflow-hidden ${shape === "circle" ? "rounded-full" : "rounded-2xl"} border-2 border-[var(--border-gold)] bg-[var(--bg-elevated)] cursor-grab active:cursor-grabbing touch-none`}
          style={{ width: size, height: size }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
        >
          {src && (
            <img
              src={src}
              alt=""
              draggable={false}
              onLoad={(e) => {
                const img = e.currentTarget;
                setNatural({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
                setOffset({ x: 0, y: 0 });
                setZoom(1);
              }}
              className="absolute max-w-none select-none pointer-events-none"
              style={{
                width: drawW,
                height: drawH,
                left: (size - drawW) / 2 + offset.x,
                top: (size - drawH) / 2 + offset.y,
              }}
            />
          )}
        </div>
        <label className="block text-xs text-[var(--text-muted)] mb-4">
          Zoom
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => {
              const next = Number(e.target.value);
              setZoom(next);
              setOffset((current) => clamp(current, next));
            }}
            className="w-full mt-1"
          />
        </label>
        <div className="flex gap-3 justify-center">
          <button onClick={onCancel} className="btn-outline-gold text-sm">Cancel</button>
          <button onClick={() => void confirm()} className="btn-gold text-sm">Use photo</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
