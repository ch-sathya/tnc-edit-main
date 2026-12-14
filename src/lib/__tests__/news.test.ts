import { beforeEach, describe, expect, it, vi } from 'vitest';

const ARTICLE_IDS = vi.hoisted(() => ({
  react: '10000000-0000-4000-8000-000000000001',
  ai: '10000000-0000-4000-8000-000000000002',
  archive: '10000000-0000-4000-8000-000000000003',
}));

vi.mock('@/integrations/supabase/client', () => {
  const rows = [
    {
      id: ARTICLE_IDS.react,
      title: 'React releases a new version',
      content: 'React introduces a collection of improvements for developers.',
      excerpt: 'A frontend technology update.',
      category: 'tech',
      tags: ['react', 'javascript'],
      source: 'React Team',
      source_url: 'https://react.dev/blog',
      created_at: '2026-01-03T00:00:00.000Z',
      published: true,
      featured: true,
    },
    {
      id: ARTICLE_IDS.ai,
      title: 'AI research update',
      content: 'A new research update from the AI community.',
      excerpt: 'An artificial intelligence update.',
      category: 'ai',
      tags: ['ai', 'research'],
      source: 'Research Team',
      source_url: 'https://example.org/ai',
      created_at: '2026-01-02T00:00:00.000Z',
      published: true,
      featured: false,
    },
    {
      id: ARTICLE_IDS.archive,
      title: 'An archived technology story',
      content: 'A story old enough to be outside the newest feed page.',
      excerpt: 'An older technology story.',
      category: 'industry',
      tags: ['industry'],
      source: 'Industry Journal',
      source_url: 'https://example.org/archive',
      created_at: '2019-01-01T00:00:00.000Z',
      published: true,
      featured: false,
    },
  ];

  const makeQuery = () => {
    const filters: Array<[string, unknown]> = [];
    let search: [string, string] | null = null;
    let start = 0;
    let end = Number.POSITIVE_INFINITY;

    const execute = () => {
      let matches = rows.filter(row => filters.every(([key, value]) => row[key as keyof typeof row] === value));
      if (search) {
        const [key, pattern] = search;
        const query = pattern.replace(/^%|%$/g, '').toLowerCase();
        matches = matches.filter(row => String(row[key as keyof typeof row] ?? '').toLowerCase().includes(query));
      }
      matches.sort((a, b) => b.created_at.localeCompare(a.created_at));
      const count = matches.length;
      return { data: matches.slice(start, end + 1), count, error: null };
    };

    const builder = {
      select() { return this; },
      eq(key: string, value: unknown) { filters.push([key, value]); return this; },
      order() { return this; },
      range(from: number, to: number) { start = from; end = to; return this; },
      ilike(key: string, pattern: string) { search = [key, pattern]; return this; },
      maybeSingle() { return Promise.resolve({ data: execute().data[0] ?? null, error: null }); },
      then(resolve: (value: ReturnType<typeof execute>) => unknown, reject?: (reason: unknown) => unknown) {
        return Promise.resolve(execute()).then(resolve, reject);
      },
    };
    return builder;
  };

  return { supabase: { from: () => makeQuery() } };
});

import {
  clearNewsCache,
  fetchFeaturedNews,
  fetchNews,
  fetchNewsArticle,
  getNewsCacheStats,
  searchNews,
} from '../news';

describe('News API Functions', () => {
  beforeEach(() => clearNewsCache());

  it('fetches published articles and reports pagination', async () => {
    const result = await fetchNews();

    expect(result.articles).toHaveLength(3);
    expect(result.total).toBe(3);
    expect(result.hasMore).toBe(false);
    expect(result.articles[0]?.id).toBe(ARTICLE_IDS.react);
  });

  it('respects page limits', async () => {
    const result = await fetchNews({ limit: 2 });
    expect(result.articles).toHaveLength(2);
    expect(result.hasMore).toBe(true);
  });

  it('filters articles by category', async () => {
    const result = await fetchNews({ category: 'tech' });
    expect(result.articles).toHaveLength(1);
    expect(result.articles[0]?.category).toBe('tech');
  });

  it('caches identical feed requests', async () => {
    const first = await fetchNews({ limit: 2 });
    const sizeAfterFirstRequest = getNewsCacheStats().size;
    const second = await fetchNews({ limit: 2 });

    expect(second).toEqual(first);
    expect(getNewsCacheStats().size).toBe(sizeAfterFirstRequest);
  });

  it('loads a directly requested older article outside the latest feed page', async () => {
    const article = await fetchNewsArticle(ARTICLE_IDS.archive);
    expect(article?.id).toBe(ARTICLE_IDS.archive);
    expect(article?.title).toBe('An archived technology story');
  });

  it('returns null when the requested article does not exist', async () => {
    expect(await fetchNewsArticle('10000000-0000-4000-8000-000000000099')).toBeNull();
  });

  it('limits featured articles', async () => {
    const articles = await fetchFeaturedNews(1);
    expect(articles).toHaveLength(1);
    expect(articles[0]?.id).toBe(ARTICLE_IDS.react);
  });

  it('searches article titles', async () => {
    const result = await searchNews('React');
    expect(result.articles.map(article => article.id)).toContain(ARTICLE_IDS.react);
  });

  it('returns no matches for an unknown search term', async () => {
    const result = await searchNews('no-such-story');
    expect(result.articles).toHaveLength(0);
    expect(result.total).toBe(0);
  });

  it('clears cached feed requests', async () => {
    await fetchNews({ limit: 2 });
    expect(getNewsCacheStats().size).toBeGreaterThan(0);
    clearNewsCache();
    expect(getNewsCacheStats().size).toBe(0);
  });

  it('exposes cache statistics', async () => {
    await fetchNews({ limit: 1 });
    const stats = getNewsCacheStats();
    expect(stats.size).toBe(1);
    expect(stats.keys).toBeInstanceOf(Array);
    expect(stats.totalMemory).toBeGreaterThan(0);
  });

  it('maps database records into article fields', async () => {
    const result = await fetchNews({ limit: 1 });
    const article = result.articles[0];
    expect(article).toMatchObject({
      id: ARTICLE_IDS.react,
      title: 'React releases a new version',
      summary: 'A frontend technology update.',
      author: 'React Team',
      category: 'tech',
      source_url: 'https://react.dev/blog',
    });
    expect(article?.published_at).toBeTruthy();
  });
});