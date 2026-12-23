export type HelpfulnessVote = 1 | -1;

export function sortReviewsByRank<T extends { id: string; created_at?: string }>(
  reviews: T[],
  rankOrder: string[],
  likeCounts: Record<string, number> = {}
): T[] {
  if (rankOrder.length === 0) {
    return [...reviews].sort((a, b) => {
      const likeDiff = (likeCounts[b.id] || 0) - (likeCounts[a.id] || 0);
      if (likeDiff !== 0) return likeDiff;
      const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
      const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
      return bTime - aTime;
    });
  }

  const positions = new Map(rankOrder.map((id, index) => [id, index]));
  return [...reviews].sort((a, b) => {
    const aPos = positions.has(a.id) ? positions.get(a.id)! : Number.MAX_SAFE_INTEGER;
    const bPos = positions.has(b.id) ? positions.get(b.id)! : Number.MAX_SAFE_INTEGER;
    if (aPos !== bPos) return aPos - bPos;
    const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
    const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
    return bTime - aTime;
  });
}
