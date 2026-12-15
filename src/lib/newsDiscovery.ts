import type { Reading } from '@/hooks/useReading';
import type { NewsArticle } from '@/types/community';

export const topics = [
  {
    key: 'security',
    label: 'Cybersecurity',
    pattern:
      /\b(cybersecurity|cyber security|security|privacy|malware|encryption|vulnerabilit(?:y|ies)|cve|passkeys?)\b/i,
  },
  {
    key: 'open-source',
    label: 'Open source',
    pattern: /\b(open[ -]source|oss|linux|github|gitlab|maintainers?)\b/i,
  },
  {
    key: 'startups',
    label: 'Startups',
    pattern:
      /\b(startups?|founders?|venture capital|seed round|funding|series [abc])\b/i,
  },
  {
    key: 'tools',
    label: 'Developer tools',
    pattern:
      /\b(developer tools?|devtools?|ide|editor|cli|typescript|debugg(?:er|ing)|vs code|sdk|compiler|git)\b/i,
  },
];
type Story = Pick<NewsArticle, 'id' | 'title' | 'author' | 'tags'> & {
  category: string;
  summary?: string | null;
};
export const normalize = (s: string) =>
  s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
export function storyText(a: Story) {
  return normalize([a.title, a.summary, ...(a.tags ?? [])].join(' '));
}
export function newsTopics(a: Story) {
  const text = storyText(a);
  return [
    a.category,
    ...topics.filter((t) => t.pattern.test(text)).map((t) => t.key),
  ];
}
export function follows(
  a: Story,
  prefs: Pick<Reading, 'interests' | 'sources'>,
) {
  return (
    prefs.sources.includes(a.author) ||
    newsTopics(a).some((k) => prefs.interests.includes(k))
  );
}
export function allowedStory(
  a: Story,
  prefs: Pick<Reading, 'hidden' | 'muted' | 'keywords'>,
) {
  const text = storyText(a);
  return (
    !prefs.hidden.includes('/news/' + a.id) &&
    !prefs.muted.includes(a.author) &&
    !prefs.keywords.some((word) => word && text.includes(word))
  );
}
export function publisher(url: string | undefined) {
  try {
    const parsed = new URL(url ?? '');
    return ['https:', 'http:'].includes(parsed.protocol) &&
      !parsed.username &&
      !parsed.password
      ? parsed
      : null;
  } catch {
    return null;
  }
}
export function relatedStories(
  current: NewsArticle,
  articles: NewsArticle[],
  prefs: Pick<Reading, 'hidden' | 'muted' | 'keywords'>,
) {
  const labels = new Set(newsTopics(current));
  return articles
    .filter(
      (a) =>
        a.id !== current.id &&
        (!current.source_url || a.source_url !== current.source_url) &&
        allowedStory(a, prefs),
    )
    .map((a) => ({
      a,
      score:
        newsTopics(a).filter((k) => labels.has(k)).length +
        (a.tags ?? []).filter((t) => current.tags?.includes(t)).length,
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.a);
}
