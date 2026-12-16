// Public API of the open-source Lobsters project. Keep malformed rows out of
// the shared batch so a single invalid date cannot interrupt other sources.
export function lobstersRows(payload: unknown, categorize: (text: string) => string) {
  if (!Array.isArray(payload)) throw new Error("Unexpected Lobsters response");
  return payload.slice(0, 30).flatMap(item => {
    if (typeof item?.title !== "string" || !item.title.trim() ||
        typeof item.created_at !== "string" || !Number.isFinite(Date.parse(item.created_at))) return [];
    const link = item.url || item.comments_url;
    if (typeof link !== "string") return [];
    try {
      const url = new URL(link);
      if (url.protocol !== "https:" || url.username || url.password) return [];
    } catch {
      return [];
    }
    const tags: string[] = Array.isArray(item.tags)
      ? item.tags.filter((t: unknown) => typeof t === "string").slice(0, 5) : [];
    const title = item.title.trim().slice(0, 300);
    const text = typeof item.description_plain === "string" ? item.description_plain.trim() : "";
    const summary = text || (tags.length ? tags.join(" · ") : "Discussion on Lobsters");
    return [{
      title, content: text.slice(0, 2000) || title, excerpt: summary.slice(0, 280),
      category: categorize([title, ...tags].join(" ")), tags,
      image_url: null, source_url: link, source: "Lobsters", published: true,
      featured: false, created_at: new Date(item.created_at).toISOString(),
    }];
  });
}
