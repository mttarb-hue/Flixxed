export type MentionMember = {
  user_id: string;
  username: string | null;
  display_name: string | null;
};

/** Find @username, @"Display Name", or @DisplayName (no spaces) in chat text. */
export function findMentionedUserIds(
  body: string,
  members: MentionMember[],
  authorId: string
): string[] {
  const text = body.trim();
  if (!text) return [];

  const lower = text.toLowerCase();
  const ids = new Set<string>();

  for (const member of members) {
    if (!member.user_id || member.user_id === authorId) continue;

    const username = member.username?.trim().toLowerCase();
    if (username && lower.includes(`@${username}`)) {
      ids.add(member.user_id);
      continue;
    }

    const display = member.display_name?.trim();
    if (!display) continue;

    if (lower.includes(`@"${display.toLowerCase()}"`)) {
      ids.add(member.user_id);
      continue;
    }

    if (!display.includes(" ") && lower.includes(`@${display.toLowerCase()}`)) {
      ids.add(member.user_id);
    }
  }

  const byDisplayLength = [...members]
    .filter((m) => m.user_id && m.user_id !== authorId && m.display_name?.includes(" "))
    .sort((a, b) => (b.display_name?.length || 0) - (a.display_name?.length || 0));

  for (const member of byDisplayLength) {
    const display = member.display_name?.trim();
    if (!display) continue;
    const needle = `@${display}`;
    if (lower.includes(needle.toLowerCase())) {
      ids.add(member.user_id);
    }
  }

  return [...ids];
}

export function mentionSnippet(body: string, maxLen = 140): string {
  const t = body.trim().replace(/\s+/g, " ");
  if (t.length <= maxLen) return t;
  return `${t.slice(0, maxLen - 1)}…`;
}