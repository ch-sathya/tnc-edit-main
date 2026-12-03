import { describe, expect, it } from 'vitest';
import { safeRedirectPath } from '../safeRedirect';

describe('safeRedirectPath', () => {
  it('keeps safe in-app paths, queries, and fragments', () => {
    expect(safeRedirectPath('/connections?tab=requests#pending')).toBe(
      '/connections?tab=requests#pending',
    );
  });

  it('falls back for external destinations and auth loops', () => {
    expect(safeRedirectPath('https://outside.example')).toBe('/portfolio');
    expect(safeRedirectPath('//outside.example')).toBe('/portfolio');
    expect(safeRedirectPath('/auth')).toBe('/portfolio');
    expect(safeRedirectPath('/setup-username?redirect=/auth')).toBe('/portfolio');
  });
});