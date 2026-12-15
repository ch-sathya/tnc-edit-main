import { it, expect } from 'vitest';
import { portablePreferences, readPreferences } from '../preferenceTransfer';
const settings = {
  compact: true,
  personalized: false,
  sources: ['Wire'],
  muted: [],
  interests: ['tools'],
  keywords: ['test'],
};
it('transfers feed choices without identity or history', () => {
  const file = portablePreferences({
    ...settings,
    history: ['secret'],
    recent: ['secret'],
    saved: ['secret'],
    hidden: ['secret'],
    trackHistory: true,
  });
  expect(readPreferences(file)).toEqual(settings);
  expect(JSON.stringify(file)).not.toContain('secret');
});
it('rejects unknown versions, malformed lists and attempts to enable tracking', () => {
  for (const patch of [
    { version: 2 },
    { trackHistory: true },
    { sources: [42] },
    { keywords: [' '] },
    { interests: Array(501).fill('x') },
  ]) {
    expect(() =>
      readPreferences({ version: 1, ...settings, ...patch }),
    ).toThrow();
  }
});
