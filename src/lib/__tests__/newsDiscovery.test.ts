import { describe, it, expect } from 'vitest';
import {
  allowedStory,
  follows,
  newsTopics,
  normalize,
  publisher,
  relatedStories,
} from '../newsDiscovery';
import type { NewsArticle } from '@/types/community';
const story: NewsArticle = {
  id: 'one',
  title: 'Open-source browser',
  summary: 'New developer tools',
  tags: ['encryption'],
  category: 'tech',
  content: '',
  author: 'Wire',
  published_at: '2026-01-05',
  source_url: 'https://example.com/one',
};
const prefs = { hidden: [], keywords: [], muted: [] };
describe('News discovery', () => {
  it('combines tags, summaries and titles while retaining categories', () => {
    expect(newsTopics(story)).toEqual([
      'tech',
      'security',
      'open-source',
      'tools',
    ]);
    expect(follows(story, { sources: [], interests: ['tools'] })).toBe(true);
    expect(follows(story, { sources: ['Wire'], interests: [] })).toBe(true);
  });
  it('matches normalized phrases and muted sources', () => {
    expect(
      allowedStory(story, {
        ...prefs,
        keywords: [normalize('  Ｄeveloper   TOOLS ')],
      }),
    ).toBe(false);
    expect(allowedStory(story, { ...prefs, muted: ['Wire'] })).toBe(false);
  });
  it('excludes hidden and duplicate stories from recommendations', () => {
    const other = { ...story, id: 'two', source_url: 'https://example.com/2' };
    expect(
      relatedStories(
        story,
        [
          story,
          { ...story, id: 'duplicate' },
          other,
          { ...other, id: 'hidden', source_url: 'https://example.com/3' },
        ],
        { ...prefs, hidden: ['/news/hidden'] },
      ),
    ).toEqual([other]);
  });
  it('restricts outbound publisher links', () => {
    expect(publisher(story.source_url)?.hostname).toBe('example.com');
    for (const url of [
      'javascript:test',
      'https://user@example.com',
      '//example.com',
    ])
      expect(publisher(url)).toBeNull();
  });
});
