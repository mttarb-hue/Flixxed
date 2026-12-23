"use client";

import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";

interface ReportModalProps {
  username: string;
  onClose: () => void;
  onSubmit: (reason: string, description: string) => Promise<string | null>;
}

export default function ReportModal({ username, onClose, onSubmit }: ReportModalProps) {
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [sending, setSending] = useState(false);

  async function submit() {
    setSending(true);
    setError("");
    const submitError = await onSubmit(reason.trim(), description.trim());
    setSending(false);
    setConfirm(false);
    if (submitError) {
      setError(submitError);
      return;
    }
    onClose();
  }

  return (
    <>
      <div className="fixed inset-0 z-[80] bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
        <div className="cinema-card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold">Report</h3>
            <button onClick={onClose} className="text-2xl text-[var(--text-muted)] hover:text-white">×</button>
          </div>
          {error && <p className="text-red-400 text-sm mb-3">{error}</p>}
          <label className="block text-sm text-[var(--text-secondary)] mb-1">Reason for report</label>
          <input
            className="cinema-input mb-4"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for report"
          />
          <label className="block text-sm text-[var(--text-secondary)] mb-1">Description</label>
          <textarea
            className="cinema-input min-h-[90px] mb-4"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what happened"
          />
          <label className="block text-sm text-[var(--text-secondary)] mb-1">Username</label>
          <input
            className="cinema-input mb-5"
            value={username ? (username.startsWith("@") ? username : `@${username}`) : ""}
            readOnly
            placeholder="No username on account"
          />
          <div className="flex gap-3">
            <button
              onClick={() => {
                if (!reason.trim() || !description.trim()) {
                  setError("Add a reason and a description.");
                  return;
                }
                setConfirm(true);
              }}
              disabled={sending}
              className="btn-gold text-sm flex-1"
            >
              Submit
            </button>
            <button onClick={onClose} className="btn-outline-gold text-sm flex-1">Cancel</button>
          </div>
        </div>
      </div>
      {confirm && (
        <ConfirmDialog
          title="Are you sure? False accusations can lead to account removal"
          confirmLabel="Submit report"
          onCancel={() => setConfirm(false)}
          onConfirm={() => void submit()}
        />
      )}
    </>
  );
}
