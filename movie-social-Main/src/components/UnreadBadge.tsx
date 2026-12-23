export function unreadBadgeText(count: number) {
  if (count <= 0) return "";
  return count > 9 ? "9+" : String(count);
}

export default function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold leading-none">
      {unreadBadgeText(count)}
    </span>
  );
}
