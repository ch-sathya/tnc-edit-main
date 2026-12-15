import { expect, it } from 'vitest';
import { parseItem, postLink, remember } from '../reading';
it('accepts only internal story and discussion references', () => {
  expect(parseItem(postLink('group', 'post'))).toMatchObject({
    id: 'post',
    group: 'group',
  });
  expect(parseItem('/news/123')).toMatchObject({ id: '123', group: null });
  for (const url of [
    'https://example.com/news/123',
    '/news/../settings',
    '//news/story',
    '/news/%2F',
    '/community?group=g&post=x&other=y',
  ])
    expect(parseItem(url)).toBeNull();
});
it('keeps a bounded, deduplicated, most-recent-first history', () => {
  const paths = Array.from({ length: 101 }, (_, i) => '/news/' + i);
  const history = paths.reduce(remember, [] as string[]);
  expect(history).toHaveLength(100);
  expect(history).not.toContain('/news/0');
  expect(remember(history, '/news/10').slice(0, 2)).toEqual([
    '/news/10',
    '/news/100',
  ]);
  expect(remember(history, '/news/10')).toHaveLength(100);
});
