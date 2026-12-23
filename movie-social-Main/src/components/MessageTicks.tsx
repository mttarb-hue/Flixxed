function formatStamp(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function MessageTicks({
  createdAt,
  deliveredAt,
  readAt,
  mine,
}: {
  createdAt?: string | null;
  deliveredAt?: string | null;
  readAt?: string | null;
  mine: boolean;
}) {
  const stamp = formatStamp(readAt || deliveredAt || createdAt);
  const delivered = Boolean(deliveredAt) || deliveredAt === undefined;
  const read = Boolean(readAt);
  const tickColor = read ? "text-[#1d9bf0]" : "text-[#9ca3af]";

  return (
    <div className={`mt-1 flex items-center gap-1 text-[10px] ${mine ? "justify-end text-[#0a0c12]/70" : "text-[var(--text-muted)]"}`}>
      <span>{stamp}</span>
      {mine && (
        <span
          className={`inline-flex items-center text-[13px] font-black leading-none ${tickColor}`}
          aria-label={read ? "Read" : delivered ? "Delivered" : "Sent"}
        >
          <span>✓</span>
          {(delivered || read) && <span className="-ml-[0.38em]">✓</span>}
        </span>
      )}
    </div>
  );
}
