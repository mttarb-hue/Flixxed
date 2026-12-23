export const CHAT_REACTION_EMOJIS = ["❤️", "😭", "💀", "😔", "😤"] as const;

export type ChatReactionEmoji = (typeof CHAT_REACTION_EMOJIS)[number];

export const CHAT_REACTION_KEYS = ["heart", "cry", "skull", "sad", "mad"] as const;

export type ChatReactionKey = (typeof CHAT_REACTION_KEYS)[number];

const EMOJI_TO_KEY: Record<ChatReactionEmoji, ChatReactionKey> = {
  "❤️": "heart",
  "😭": "cry",
  "💀": "skull",
  "😔": "sad",
  "😤": "mad",
};

const KEY_TO_EMOJI: Record<ChatReactionKey, ChatReactionEmoji> = {
  heart: "❤️",
  cry: "😭",
  skull: "💀",
  sad: "😔",
  mad: "😤",
};

/** Legacy rows stored raw emoji before key-based storage. */
const LEGACY_EMOJI_ALIASES: Record<string, ChatReactionKey> = {
  "❤": "heart",
  "❤️": "heart",
  "😭": "cry",
  "💀": "skull",
  "😔": "sad",
  "😤": "mad",
};

export type ChatReactionRow = {
  id: string;
  user_id: string;
  emoji: string;
  message_id: string | null;
  community_post_id: string | null;
};

export type ChatReactionSummary = {
  counts: Partial<Record<ChatReactionEmoji, number>>;
  mine: ChatReactionEmoji | null;
};

export function chatReactionKey(emoji: ChatReactionEmoji): ChatReactionKey {
  return EMOJI_TO_KEY[emoji];
}

export function chatReactionFromStored(value: string): ChatReactionEmoji | null {
  if ((CHAT_REACTION_KEYS as readonly string[]).includes(value)) {
    return KEY_TO_EMOJI[value as ChatReactionKey];
  }
  if ((CHAT_REACTION_EMOJIS as readonly string[]).includes(value)) {
    return value as ChatReactionEmoji;
  }
  const legacy = LEGACY_EMOJI_ALIASES[value];
  return legacy ? KEY_TO_EMOJI[legacy] : null;
}

export function isChatReactionEmoji(value: string): value is ChatReactionEmoji {
  return chatReactionFromStored(value) !== null;
}

export function emptyReactionSummary(): ChatReactionSummary {
  return { counts: {}, mine: null };
}

export function toggleReactionSummary(
  summary: ChatReactionSummary,
  emoji: ChatReactionEmoji
): ChatReactionSummary {
  const next: ChatReactionSummary = {
    counts: { ...summary.counts },
    mine: summary.mine,
  };

  if (next.mine === emoji) {
    const left = (next.counts[emoji] || 1) - 1;
    if (left <= 0) delete next.counts[emoji];
    else next.counts[emoji] = left;
    next.mine = null;
    return next;
  }

  if (next.mine) {
    const prev = next.mine;
    const left = (next.counts[prev] || 1) - 1;
    if (left <= 0) delete next.counts[prev];
    else next.counts[prev] = left;
  }

  next.counts[emoji] = (next.counts[emoji] || 0) + 1;
  next.mine = emoji;
  return next;
}

export function buildReactionMap(
  rows: ChatReactionRow[],
  ids: string[],
  field: "message_id" | "community_post_id",
  currentUserId?: string | null
): Record<string, ChatReactionSummary> {
  const map: Record<string, ChatReactionSummary> = {};
  for (const id of ids) {
    map[id] = emptyReactionSummary();
  }
  for (const row of rows) {
    const targetId = row[field];
    if (!targetId || !ids.includes(targetId)) continue;
    const emoji = chatReactionFromStored(row.emoji);
    if (!emoji) continue;
    const summary = map[targetId];
    summary.counts[emoji] = (summary.counts[emoji] || 0) + 1;
    if (currentUserId && row.user_id === currentUserId) {
      summary.mine = emoji;
    }
  }
  return map;
}