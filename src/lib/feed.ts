export function engagement(
  item: {
    created_at: string;
    upvotes: number;
    downvotes: number;
    comment_count: number;
  },
  sort: string,
  now: number,
) {
  const net = item.upvotes - item.downvotes;
  const hours = Math.max(0, (now - Date.parse(item.created_at)) / 3600000);
  if (sort === 'top') return net;
  if (sort === 'new') return -hours;
  const score = net + Math.min(20, item.comment_count) * 0.35;
  return score <= 0
    ? score - hours / 1000
    : score / Math.pow(hours + 2, sort === 'rising' ? 2 : 1.35);
}
