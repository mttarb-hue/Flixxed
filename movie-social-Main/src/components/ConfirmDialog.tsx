"use client";

import { createPortal } from "react-dom";

interface ConfirmDialogProps {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[90] bg-black/70 flex items-center justify-center p-4">
      <div className="cinema-card p-6 w-full max-w-sm text-center">
        <h2 className="text-lg font-semibold mb-2">{title}</h2>
        {message && <p className="text-sm text-[var(--text-secondary)] mb-5">{message}</p>}
        {!message && <div className="mb-5" />}
        <div className="flex gap-3 justify-center">
          <button onClick={onCancel} className="btn-outline-gold text-sm">
            {cancelLabel}
          </button>
          <button onClick={onConfirm} className="btn-gold text-sm">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
