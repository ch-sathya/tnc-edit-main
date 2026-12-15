import { it, expect } from 'vitest';
import { workspaceMatches } from '../workspaceMatches';
it('returns every literal match at its Monaco location', () => {
  const hits = workspaceMatches('X\na.b a.B a-b', 'a.b', false, false);
  expect(hits.map((h) => [h.line, h.column])).toEqual([
    [2, 1],
    [2, 5],
  ]);
});
it('respects case, word boundaries and search limits', () => {
  expect(
    workspaceMatches('Cat cat cats _cat cat$ cat', 'cat', true, true).map(
      (h) => h.column,
    ),
  ).toEqual([5, 24]);
  expect(workspaceMatches('a'.repeat(200), 'a', false, false)).toHaveLength(
    100,
  );
  expect(workspaceMatches('abc', '', false, false)).toEqual([]);
});
