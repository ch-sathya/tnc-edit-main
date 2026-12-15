import { expect, it } from 'vitest';
import { engagement } from '../feed';
import { safeRedirectPath } from '../safeRedirect';
const now = Date.parse('2026-01-10T00:00:00Z');
const post = {
  upvotes: 10,
  downvotes: 3,
  comment_count: 0,
  created_at: new Date(now).toISOString(),
};
it('ranks by net votes with time decay only on hot and rising', () => {
  const old = { ...post, created_at: '2026-01-01T00:00:00Z' };
  expect(engagement(old, 'top', now)).toBe(7);
  for (const mode of ['hot', 'rising', 'new'])
    expect(engagement(post, mode, now)).toBeGreaterThan(
      engagement(old, mode, now),
    );
});
it('defaults to Home and keeps an invitation intact', () => {
  expect(safeRedirectPath(null)).toBe('/home');
  expect(safeRedirectPath('/collaborate/join?code=12345678')).toBe(
    '/collaborate/join?code=12345678',
  );
});
