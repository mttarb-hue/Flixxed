export const CHAT_EDIT_WINDOW_MS = 10 * 60 * 1000;

export function canEditChatMessage(createdAt: string | null | undefined, senderId: string, currentUserId?: string | null) {
  if (!currentUserId || !createdAt || senderId !== currentUserId) return false;
  const created = new Date(createdAt).getTime();
  if (Number.isNaN(created)) return false;
  return Date.now() - created <= CHAT_EDIT_WINDOW_MS;
}