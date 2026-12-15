import { describe, expect, it } from 'vitest';
import { safeRedirectPath } from '../safeRedirect';

describe('safeRedirectPath', () => {
  it('keeps safe in-app paths, queries, and fragments', () => {
    expect(safeRedirectPath('/connections?tab=requests#pending')).toBe(
      '/connections?tab=requests#pending',
    );
  });

  it('falls back for external destinations and auth loops', () => {
    expect(safeRedirectPath('https://outside.example')).toBe('/home');
    expect(safeRedirectPath('//outside.example')).toBe('/home');
    expect(safeRedirectPath('/auth')).toBe('/home');
    expect(safeRedirectPath('/setup-username?redirect=/auth')).toBe('/home');
  });
});
it.each(['/Auth/', '/SETUP-USERNAME/', '/%61uth', '/auth///?redirect=/settings'])(
  'prevents a redirect loop through %s',
  path => expect(safeRedirectPath(path)).toBe('/home'),
);
